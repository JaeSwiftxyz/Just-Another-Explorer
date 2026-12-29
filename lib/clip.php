<?php
declare(strict_types=1);

/**
 * Small copies of the wallet films, because Discord only plays a real video file. The page asks for one as soon as
 * a film is on screen; films/worker.mjs makes it, and nginx serves the finished file from /clips/.
 */

const CLIP_FRESH = 604800;
const CLIP_QUEUE = 30;

function clips_dir(): string
{
    return getenv('SX_CLIPS') ?: '/var/lib/just-another-explorer/clips';
}

/** A film's finished copy, as [video address, picture address], or null while there is none. */
function clip_links(string $slug, string $id): ?array
{
    $file = clips_dir() . "/$slug-$id.mp4";
    // the time is in the address so that a newer copy is not mistaken for the one a chat already has
    $link = fn(string $end) => SEO_SITE . "/clips/$slug-$id.$end?v=" . filemtime($file);
    return is_file($file) ? [$link('mp4'), $link('jpg')] : null;
}

/** Says whether a film can be played in a chat yet, and puts it in the queue when nobody has. */
function api_clip(string $slug, string $id, string $ip): array
{
    if (!sol_base58($id) || seo_film("/video/$slug/$id") === null) {
        return api_error(400, 'unknown');
    }
    $file = clips_dir() . "/$slug-$id";
    $job = clips_dir() . "/queue/$slug-$id";
    $newer = fn(string $path, int $age) => is_file($path) && time() - (int) filemtime($path) < $age;
    clearstatcache();
    $waiting = glob(clips_dir() . '/queue/*') ?: [];
    if (in_array($job, $waiting, true)) {
        return api_ok_body(['state' => 'making', 'ahead' => count(array_filter($waiting, fn($other) => @filemtime($other) < @filemtime($job)))]);
    }
    if ($newer("$file.mp4", CLIP_FRESH)) {
        return api_ok_body(['state' => 'ready']);
    }
    if ($newer("$file.failed", 600)) {
        return api_ok_body(['state' => 'failed']);
    }
    if (count($waiting) >= CLIP_QUEUE || !limits_take('clip', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    return api_ok_body(@touch($job) ? ['state' => 'making', 'ahead' => count($waiting)] : ['state' => 'failed']);
}
