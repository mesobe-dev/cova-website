<?php

declare(strict_types=1);

/**
 * Simple contact form endpoint for cova.ca PHP hosting.
 * Config: copy contact.config.example.php → contact.config.php on the server.
 */

ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function json_response(int $status, array $payload): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload);
    exit;
}

function header_safe(string $value): string
{
    return str_replace(["\r", "\n", "\0"], '', $value);
}

function client_ip(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '0.0.0.0';
}

function rate_limit_ok(int $max, int $windowSeconds): bool
{
    $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cova-contact-rate';
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        return true;
    }

    $file = $dir . DIRECTORY_SEPARATOR . hash('sha256', client_ip()) . '.json';
    $now = time();
    $handle = fopen($file, 'c+');
    if ($handle === false) {
        return true;
    }

    flock($handle, LOCK_EX);
    $raw = stream_get_contents($handle);
    $hits = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
    if (!is_array($hits)) {
        $hits = [];
    }

    $hits = array_values(array_filter($hits, static function ($stamp) use ($now, $windowSeconds): bool {
        return is_int($stamp) && ($now - $stamp) < $windowSeconds;
    }));

    $allowed = count($hits) < $max;
    if ($allowed) {
        $hits[] = $now;
        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, json_encode($hits));
    }

    flock($handle, LOCK_UN);
    fclose($handle);

    return $allowed;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(405, ['success' => false, 'error' => 'Method not allowed']);
}

$configPath = __DIR__ . '/contact.config.php';
if (!is_file($configPath)) {
    json_response(503, ['success' => false, 'error' => 'Email service not configured']);
}

$config = require $configPath;

$rawBody = file_get_contents('php://input') ?: '';
$body = json_decode($rawBody, true);
if (!is_array($body)) {
    $body = $_POST;
}

// Honeypot: real users leave this empty
$honeypot = trim((string) ($body['company'] ?? ''));
$maxHits = (int) ($config['rate_limit_max'] ?? 5);
$window = (int) ($config['rate_limit_window'] ?? 900);

if (!rate_limit_ok($maxHits, $window)) {
    json_response(429, ['success' => false, 'error' => 'Please try again later']);
}

if ($honeypot !== '') {
    json_response(200, ['success' => true]);
}

$name = trim((string) ($body['name'] ?? ''));
$email = trim((string) ($body['email'] ?? ''));
$message = trim((string) ($body['message'] ?? ''));

if ($name === '' || $email === '' || $message === '') {
    json_response(400, ['success' => false, 'error' => 'Missing required fields']);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(400, ['success' => false, 'error' => 'Invalid email address']);
}

$to = trim((string) ($config['contact_to'] ?? ''));
$subject = trim((string) ($config['contact_subject'] ?? 'COVA Message'));
$from = trim((string) ($config['mail_from'] ?? $to));

if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
    json_response(503, ['success' => false, 'error' => 'Email service not configured']);
}

if (!filter_var($from, FILTER_VALIDATE_EMAIL)) {
    $from = $to;
}

$name = header_safe($name);
$email = header_safe($email);
$from = header_safe($from);
$subject = header_safe($subject);

$mailBody = "Name: {$name}\nEmail: {$email}\n\n{$message}";

$headers = implode("\r\n", [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'From: COVA Website <' . $from . '>',
    'Reply-To: ' . $email,
]);

$sent = @mail($to, $subject, $mailBody, $headers, '-f' . $from);

if (!$sent) {
    error_log('Contact mail() failed for ' . $to);
    json_response(500, ['success' => false, 'error' => 'Failed to send message']);
}

json_response(200, ['success' => true]);
