<?php
declare(strict_types=1);

function lap_tx(int $t, array $sol, array $pre = [], array $post = [], array $more = []): array
{
    return ['blockTime' => $t] + p_tx('s' . $t, $sol, $pre, $post, $more);
}

/** Bought for 1 SOL on day 10, sold a minute later for 5 SOL, bought again on day 12 and sold for almost nothing. */
function lap_wallet(): array
{
    $d = fn(int $day, int $s = 0) => $day * 86400 + $s;
    $some = [[I_ME, I_OTHER, '1000000']];
    return [
        lap_tx($d(13), [I_ME => [5000, 0]], [], [], ['err' => ['InstructionError' => [0, 'x']]]),
        lap_tx($d(12, 60), [I_ME => [1000005000, 1100000000]], $some, []),
        lap_tx($d(12), [I_ME => [3000005000, 1000000000]], [], $some),
        lap_tx($d(10, 60), [I_ME => [1000005000, 6000000000]], $some, []),
        lap_tx($d(10), [I_ME => [2000005000, 1000000000]], [], $some),
    ];
}

function lap_sol_price(string $url): array
{
    $asked = json_decode((string) substr(rawurldecode($url), strpos(rawurldecode($url), '{') ?: 0), true);
    return ['coins' => array_map(fn($times) => ['prices' => array_map(fn($t) => ['timestamp' => $t, 'price' => 100.0], $times)], $asked)];
}

/** What each perps app says about a wallet that never used it, or null for any other address. */
function lap_no_perps(string $url): ?array
{
    return match (true) {
        str_contains($url, 'perps-api.jup.ag') => ['count' => 0, 'dataList' => []],
        str_contains($url, 'phoenix.trade') => ['error' => 'User not found'],
        str_contains($url, 'pacifica.fi/api/v1/account/settings') => ['success' => true, 'data' => ['privacy_mode' => 'none']],
        str_contains($url, 'pacifica.fi') => ['success' => true, 'data' => [], 'has_more' => false],
        default => null,
    };
}

/** Reads every perps app to the end, with $answers in place of the empty ones. */
function lap_perps_all(array $answers): array
{
    $asked = [];
    $http = function (string $url) use ($answers, &$asked): ?array {
        $asked[] = $url;
        foreach ($answers as $part => $answer) {
            if (str_contains($url, $part)) {
                return $answer;
            }
        }
        return lap_no_perps($url);
    };
    $state = LAP_START;
    for ($i = 0; $i < 60 && $state['stage'] !== 'prices'; $i++) {
        $state = lap_perps_read($state, I_ME, $http, 1000 + $i);
    }
    return [$state, $asked];
}

function lap_phoenix(string $sig, float $before, float $after, string $pnl, array $more = []): array
{
    return $more + ['marketSymbol' => 'SOL', 'signature' => $sig, 'orderSequenceNumber' => null, 'timestamp' => '1970-01-02T00:00:00Z', 'baseLotsBefore' => (string) $before, 'baseLotsAfter' => (string) $after, 'baseLotsDelta' => (string) ($after - $before), 'price' => '10', 'realizedPnl' => $pnl, 'fees' => '0.5', 'tradeType' => 'market'];
}

function lap_pacifica(?int $order, string $side, string $pnl, array $more = []): array
{
    return $more + ['order_id' => $order, 'symbol' => 'BTC', 'amount' => '2', 'price' => '100', 'fee' => '0.1', 'pnl' => $pnl, 'side' => $side, 'created_at' => 86400000, 'cause' => 'normal'];
}

test('an order filled in pieces is one perps trade, on Phoenix and on Pacifica', function (): void {
    [$state] = lap_perps_all([
        'trades-history' => ['data' => [lap_phoenix('b', -4, 0, '3'), lap_phoenix('b', -10, -4, '2'), lap_phoenix('a', 0, -10, '0')], 'hasMore' => false],
        'trades/history' => ['success' => true, 'data' => [lap_pacifica(7, 'close_long', '-5'), lap_pacifica(7, 'close_long', '-6'), lap_pacifica(6, 'open_long', '-0.1')], 'has_more' => false],
    ]);
    $p = lap_perps($state['perps']);
    assert_same([2, 1, [5.0], [-11.0]], [$p['closes'], $p['wins'], $p['win_run'], $p['loss_run']]);
    assert_same([800.0, 1.8], [$p['volume'], $p['fees']]);
    assert_same(['short', 'long'], array_values(array_unique(array_column($state['perps'], 'side'))));
    assert_same(true, $state['perps_read']);
});

test('a position that turns over in one fill counts as closing the old side', function (): void {
    [$state] = lap_perps_all(['trades-history' => ['data' => [lap_phoenix('a', 3, -2, '4')], 'hasMore' => false]]);
    assert_same([['long', 4.0]], array_map(fn($r) => [$r['side'], $r['pnl']], array_values($state['perps'])));
});

test('one fall is one liquidation per coin, and a piece closed at a profit is not shown as a loss', function (): void {
    $liquidated = ['cause' => 'market_liquidation'];
    [$state] = lap_perps_all([
        'trades-history' => ['data' => [lap_phoenix('x', 5, 0, '-9', ['tradeType' => 'liquidation'])], 'hasMore' => false],
        'trades/history' => ['success' => true, 'data' => [
            lap_pacifica(9, 'close_long', '-5', $liquidated), lap_pacifica(8, 'close_long', '-6', ['created_at' => 86460000] + $liquidated), lap_pacifica(5, 'close_short', '40', ['symbol' => 'XMR'] + $liquidated),
            lap_pacifica(null, 'open_long', '0', ['cause' => 'insolvency_liquidation']),
        ], 'has_more' => false],
    ]);
    $p = lap_perps($state['perps']);
    assert_same([['BTC', 'long', 11.0], ['SOL', 'long', 9.0]], [...array_filter($p['liquidations'], fn($l) => $l[0] === 'BTC'), ...array_filter($p['liquidations'], fn($l) => $l[0] === 'SOL')]);
    assert_same(2, count($p['liquidations']));
});

test('perps pages are followed to the end, and an order split between two pages is still one trade', function (): void {
    [$state, $asked] = lap_perps_all([
        'cursor=next%2Fone' => ['data' => [lap_phoenix('b', -10, -4, '2')], 'hasMore' => false, 'nextCursor' => null],
        'trades-history' => ['data' => [lap_phoenix('b', -4, 0, '3')], 'hasMore' => true, 'nextCursor' => 'next/one'],
    ]);
    assert_same([5.0], array_column($state['perps'], 'pnl'));
    assert_same(2, count(array_filter($asked, fn($u) => str_contains($u, 'phoenix'))));
});

test('a Pacifica account set to private is never read', function (): void {
    foreach ([['success' => true, 'data' => ['privacy_mode' => 'anonymous']], null] as $settings) {
        [$state, $asked] = lap_perps_all(['account/settings' => $settings ?? ['nonsense' => 1]]);
        assert_same([], array_filter($asked, fn($u) => str_contains($u, 'trades/history')));
        assert_same($settings !== null, $state['perps_read'], 'private is a choice, not knowing is a miss');
    }
});

test('one perps app being down leaves the others in, and says so', function (): void {
    [$state] = lap_perps_all(['phoenix' => ['error' => 'Internal error'], 'trades/history' => ['success' => true, 'data' => [lap_pacifica(7, 'close_long', '5')], 'has_more' => false]]);
    assert_same([1, false, true], [count($state['perps']), $state['perps_read'], $state['perps_missed']]);
    [$state] = lap_perps_all(['trades-history' => ['data' => array_map(fn($i) => lap_phoenix("s$i", 1, 0, '1'), range(1, 1000)), 'hasMore' => true, 'nextCursor' => 'more']]);
    assert_same([1000, false, false], [count($state['perps']), $state['perps_read'], $state['perps_missed']], 'a very busy trader is cut off, which asking again will not change');
});

test('a perps app that is briefly busy is asked again from the same place', function (): void {
    $busy = 3;
    $http = function (string $url) use (&$busy): ?array {
        if (!str_contains($url, 'phoenix')) {
            return lap_no_perps($url);
        }
        if (!str_contains($url, 'cursor')) {
            return ['data' => [lap_phoenix('b', -4, 0, '3')], 'hasMore' => true, 'nextCursor' => 'two'];
        }
        return $busy-- > 0 ? null : ['data' => [lap_phoenix('a', -4, 0, '7')], 'hasMore' => false];
    };
    $state = LAP_START;
    for ($i = 0; $i < 20 && $state['stage'] !== 'prices'; $i++) {
        $state = lap_perps_read($state, I_ME, $http, 1000 + $i);
    }
    assert_same([[3.0, 7.0], true, false], [array_column($state['perps'], 'pnl'), $state['perps_read'], $state['perps_missed']]);
});

test('facts with perps missing are only kept for a few minutes', function (): void {
    api_seed_tokens();
    $rpc = fn() => api_ok(['data' => lap_wallet(), 'paginationToken' => null]);
    $http = fn(string $url) => str_contains($url, 'pacifica') ? null : (lap_no_perps($url) ?? []);
    $file = rpc_cache_dir() . '/lap-' . sha1(I_OTHER) . '.json';
    $ask = fn(int $now) => api_lap(I_OTHER, '10.7.7.3', $rpc, $http, fn() => [], lap_sol_price(...), fn() => '', $now)['body'];
    assert_same(['ok' => true, 'done' => false, 'read' => 5, 'stage' => 'perps'], $ask(2000000), 'a miss hands back to the page, which asks again');
    $body = $ask(2000000 + LAP_PATIENCE);
    assert_same([true, false], [$body['done'], $body['perps_read']]);
    clearstatcache();
    $left = LAP_TTL - (time() - filemtime($file));
    assert_same(true, $left > 500 && $left <= 600, "kept for $left s");
});

test('a wallet film is read in steps: progress first, then the facts, then a saved copy', function (): void {
    api_seed_tokens();
    $pages = ['' => [array_slice(lap_wallet(), 0, 2), 'p2'], 'p2' => [array_slice(lap_wallet(), 2), null]];
    $calls = [];
    $rpc = function (string $method, array $params) use ($pages, &$calls): array {
        $calls[] = $params[1]['paginationToken'] ?? '';
        [$data, $next] = $pages[$params[1]['paginationToken'] ?? ''];
        return api_ok(['data' => $data, 'paginationToken' => $next]);
    };
    $http = fn(string $url) => lap_no_perps($url) ?? ['candles' => array_map(fn($i) => ['time' => 864000 + $i * 10, 'close' => 1 + $i], range(0, 6))];
    $ask = fn() => api_lap(I_ME, '10.7.7.1', $rpc, $http, fn() => [], lap_sol_price(...), fn() => 'me.sns', 2000000, 0.0)['body'];
    assert_same(['ok' => true, 'done' => false, 'read' => 2, 'stage' => 'history'], $ask());
    assert_same(['ok' => true, 'done' => false, 'read' => 5, 'stage' => 'perps'], $ask());
    assert_same(['perps', 'perps', 'prices'], [$ask()['stage'], $ask()['stage'], $ask()['stage']], 'Jupiter, Phoenix, then Pacifica');
    $body = $ask();
    assert_same(true, $body['perps_read']);
    assert_same([true, 'me.sns', 5, true, 1, 3, 2, 1], [$body['done'], $body['name'], $body['tx_count'], $body['complete'], $body['failed'], $body['active'], $body['streak'], $body['gap']]);
    assert_same([[2, 0, 2, 1], 10, 4, 1, null], [$body['days'], $body['days_from'], $body['swaps'], $body['coins'], $body['perps']]);
    assert_same([100.0, 500.0, 864000, 864060], [$body['best']['cost'], $body['best']['got'], $body['best']['from'], $body['best']['t']]);
    assert_same([[0.0, 1.0], [1.0, 7.0]], array_map(fn($p) => array_map(floatval(...), $p), [$body['best']['line'][0], $body['best']['line'][6]]));
    assert_same([200.0, 10.0, null], [$body['worst']['cost'], $body['worst']['got'], $body['worst']['line']], 'the same coin fell, so a rising line is not shown');
    assert_same(['', 'p2'], $calls);
    $ask();
    assert_same(2, count($calls), 'the saved copy is used');
});

test('leveraged trades give runs, days and liquidations, and nothing is made up without them', function (): void {
    $row = fn(int $day, float $pnl, string $type = 'Market') => lap_perps_row(['createdTime' => $day * 86400 + abs((int) $pnl), 'size' => '1000', 'fee' => '1.5', 'pnl' => (string) $pnl, 'action' => 'Decrease', 'orderType' => $type, 'positionName' => 'SOL-PERP', 'side' => 'long']);
    $open = lap_perps_row(['createdTime' => 1, 'size' => '1000', 'fee' => '1', 'pnl' => null, 'action' => 'Increase', 'orderType' => 'Market', 'positionName' => 'SOL-PERP', 'side' => 'long']);
    $p = lap_perps([$row(3, -9), $row(1, 5), $row(1, 7), $open, $row(3, -30, 'Liquidation'), $row(2, 4)]);
    assert_same([5, 3, 6000.0, 8.5], [$p['closes'], $p['wins'], $p['volume'], $p['fees']]);
    assert_same([[5.0, 7.0, 4.0], [-9.0, -30.0], true], [$p['win_run'], $p['loss_run'], $p['loss_day']]);
    assert_same([1, 12.0, 3, -39.0], [$p['best_day']['day'], $p['best_day']['usd'], $p['worst_day']['day'], $p['worst_day']['usd']]);
    assert_same([['SOL', 'long', 30.0]], $p['liquidations']);
    assert_same(null, lap_perps([]));
    assert_same(null, lap_perps([$row(1, 5)])['worst_day'], 'a wallet that never lost has no worst day');
});

test('sold too early needs a verified coin that is worth clearly more today', function (): void {
    t_tokens();
    $trades = [['t' => 1000, 'in' => [T_BONK => 100.0], 'out' => [API_USDC => 50.0]], ['t' => 5000, 'in' => [API_USDC => 60.0], 'out' => [T_BONK => 100.0]]];
    $at = fn(float $price) => lap_sales($trades, [], fn() => [T_BONK => $price], fn() => null, 9000);
    assert_same([0.6, 2.0, 140.0], [$at(2.0)['early']['sold'], $at(2.0)['early']['now'], $at(2.0)['early']['missed']]);
    assert_same(null, $at(0.62)['early']);
    assert_same([60.0, null], [$at(2.0)['best']['got'], $at(2.0)['worst']], 'one good sale is not also the worst one');
});

test('opening a liquidity position or buying an NFT is not buying a coin', function (): void {
    $bought = fn(int $decimals) => lap_read(LAP_START, [lap_tx(864000, [I_ME => [2000005000, 1000000000]], [], [], ['preTokenBalances' => [], 'postTokenBalances' => [['owner' => I_ME, 'mint' => 'thing', 'uiTokenAmount' => ['amount' => '1', 'decimals' => $decimals]]]])], I_ME)['trades'];
    assert_same([0, 1], [count($bought(0)), count($bought(6))]);
});

test('the next best and worst sales come from other coins, two of each at most', function (): void {
    $trades = [];
    foreach (['coinA' => 500, 'coinB' => 400, 'coinC' => 300, 'coinD' => 200, 'coinE' => 50, 'coinF' => 20] as $mint => $got) {
        $trades[] = ['t' => 1000, 'in' => [$mint => 10.0], 'out' => [API_USDC => 100.0]];
        $trades[] = ['t' => 2000, 'in' => [API_USDC => $got / 2], 'out' => [$mint => 5.0]];
        $trades[] = ['t' => 3000, 'in' => [API_USDC => $got / 2], 'out' => [$mint => 5.0]];
    }
    $got = fn(array $list) => array_column($list, 'got');
    $sales = lap_sales($trades, [], fn() => [], fn() => null, 9000);
    assert_same([250.0, [200.0, 150.0], 10.0, [25.0]], [$sales['best']['got'], $got($sales['more_best']), $sales['worst']['got'], $got($sales['more_worst'])]);
});

test('the film pages and their data have routes, and a bad address is refused', function (): void {
    assert_same(['type' => 'api_lap', 'id' => I_ME], route_for('/explorer/api/address/' . I_ME . '/lap'));
    assert_same(['type' => 'victory-lap', 'id' => I_ME], route_for('/address/' . I_ME . '/victory-lap'));
    assert_contains('Walk of shame', og_meta_tags(route_for('/address/' . I_ME . '/walk-of-shame'), []));
    assert_same(400, api_lap('nope', '10.7.7.2')['status']);
});
