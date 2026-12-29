<?php
declare(strict_types=1);

test('the copy of a film for Discord is queued once, then linked from the page when it is there', function (): void {
    $dir = sys_get_temp_dir() . '/sx-clips-' . bin2hex(random_bytes(4));
    mkdir("$dir/queue", 0777, true);
    putenv("SX_CLIPS=$dir");
    $path = '/video/five-stars/' . I_ME;
    $file = "$dir/five-stars-" . I_ME;
    $job = "$dir/queue/five-stars-" . I_ME;
    $ask = fn() => api_clip('five-stars', I_ME, '10.9.9.1')['body'];
    $tags = fn() => og_meta_tags(route_for($path), ['REQUEST_URI' => $path]);

    assert_same(['type' => 'api_clip', 'id' => 'five-stars/' . I_ME], route_for('/api/clip/five-stars/' . I_ME));
    foreach ([['nonsense', I_ME], ['five-stars', 'nonsense'], ['../five-stars', I_ME], ['five-stars', '../../../etc/passwd']] as [$slug, $id]) {
        assert_same(400, api_clip($slug, $id, '10.9.9.1')['status'], "$slug $id");
    }
    assert_same([], glob("$dir/queue/*"));
    assert_contains('og:type" content="website"', $tags());
    assert_not_contains('og:video', $tags());

    touch("$dir/queue/one-star-" . I_ME, time() - 5);
    assert_same(['ok' => true, 'state' => 'making', 'ahead' => 1], $ask());
    assert_same(['ok' => true, 'state' => 'making', 'ahead' => 1], $ask());
    assert_same(2, count(glob("$dir/queue/*")));

    unlink($job);
    touch("$file.failed");
    assert_same('failed', $ask()['state']);
    touch("$file.failed", time() - 700);
    assert_same('making', $ask()['state'], 'a failure is tried again later');

    unlink($job);
    touch("$file.mp4", 1700000000);
    touch("$file.jpg", 1700000000);
    assert_contains('og:video" content="https://justanotherexplorer.com/clips/five-stars-' . I_ME . '.mp4?v=1700000000"', $tags(), 'an old copy still plays');
    assert_contains('og:image" content="https://justanotherexplorer.com/clips/five-stars-' . I_ME . '.jpg?v=1700000000"', $tags());
    assert_true(strpos($tags(), 'video.other') > strpos($tags(), 'twitter:card'), 'Discord believes the last one');
    assert_same('making', $ask()['state'], 'an old copy is made again');
    unlink($job);
    touch("$file.mp4");
    assert_same(['ok' => true, 'state' => 'ready'], $ask());

    for ($i = 0; $i < CLIP_QUEUE; $i++) {
        touch("$dir/queue/other-$i");
    }
    assert_same(429, api_clip('not-now-mama', I_ME, '10.9.9.2')['status'], 'a full queue takes no more');
    array_map(unlink(...), [...glob("$dir/queue/*"), ...glob("$dir/*.*")]);
    rmdir("$dir/queue");
    rmdir($dir);
    putenv('SX_CLIPS');
});
