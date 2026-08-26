<?php

declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = rawurldecode($path);

if ($path === '/api/contact' || $path === '/api/contact.php') {
    require __DIR__ . '/api/contact.php';
    return true;
}

$root = __DIR__;
$candidate = $root . $path;

if ($path === '/' || $path === '') {
    $candidate = $root . '/concept01.html';
}

if (is_dir($candidate)) {
    $index = rtrim($candidate, '/\\') . '/index.html';
    if (is_file($index)) {
        $candidate = $index;
    }
}

if (!is_file($candidate)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Not found';
    return true;
}

$extension = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
$types = [
    'html' => 'text/html; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'js' => 'application/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'gif' => 'image/gif',
    'svg' => 'image/svg+xml',
    'webp' => 'image/webp',
    'webm' => 'video/webm',
    'mp4' => 'video/mp4',
    'ico' => 'image/x-icon',
    'woff' => 'font/woff',
    'woff2' => 'font/woff2',
];

header('Content-Type: ' . ($types[$extension] ?? 'application/octet-stream'));
readfile($candidate);

return true;