<?php
/**
 * تبادل‌چی v2 — بارگذاری امن تنظیمات
 * ترتیب اولویت:
 * ۱. متغیرهای محیطی سیستم و فایل .env در ریشه پروژه
 * ۲. فایل core/config.local.php (خارج از مخزن عمومی)
 * ۳. مقادیر پیش‌فرض ایمن (بدون هیچ کلید یا رمز افشاشده)
 */

// منطقه زمانی ایران (هماهنگ با SET time_zone='+03:30' در اتصال MySQL)
date_default_timezone_set('Asia/Tehran');

// ۱. بارگذاری فایل .env در صورت وجود
$envFile = dirname(__DIR__) . '/.env';
if (is_readable($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
            continue;
        }
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k);
        $v = trim($v, " \t\n\r\0\x0B\"'");
        if ($k !== '' && getenv($k) === false) {
            putenv("$k=$v");
            $_ENV[$k] = $v;
        }
    }
}

// ۲. بارگذاری config.local.php در صورت وجود
if (file_exists(__DIR__ . '/config.local.php')) {
    require_once __DIR__ . '/config.local.php';
}

function _env(string $key, $default = '') {
    $v = $_ENV[$key] ?? getenv($key);
    if ($v === false || $v === null || $v === '') {
        return $default;
    }
    if (strtolower((string)$v) === 'true') return true;
    if (strtolower((string)$v) === 'false') return false;
    return $v;
}

function _cfg(string $k, $v): void {
    if (!defined($k)) {
        define($k, $v);
    }
}

_cfg('APP_ENV',   (string)_env('APP_ENV', 'production'));
_cfg('DEV_MODE',  (bool)_env('DEV_MODE', false));

_cfg('DB_DRIVER',  (string)_env('DB_DRIVER', 'mysql'));
_cfg('DB_HOST',    (string)_env('DB_HOST', 'localhost'));
_cfg('DB_PORT',    (int)_env('DB_PORT', 3306));
_cfg('DB_USER',    (string)_env('DB_USER', ''));
_cfg('DB_PASS',    (string)_env('DB_PASS', ''));
_cfg('DB_NAME',    (string)_env('DB_NAME', ''));
_cfg('DB_CHARSET', (string)_env('DB_CHARSET', 'utf8mb4'));

_cfg('JWT_SECRET', (string)_env('JWT_SECRET', ''));
_cfg('JWT_TTL',    (int)_env('JWT_TTL', 604800)); // 7 days
_cfg('OTP_TTL',    (int)_env('OTP_TTL', 120));    // 120 seconds
_cfg('MAX_UPLOAD', (int)_env('MAX_UPLOAD_MB', 5)); // MB

// SMS Provider
_cfg('IRANPAYAMAK_API_KEY',      (string)_env('IRANPAYAMAK_API_KEY', ''));
_cfg('IRANPAYAMAK_PATTERN_CODE', (string)_env('IRANPAYAMAK_PATTERN_CODE', ''));
_cfg('IRANPAYAMAK_LINE_NUMBER',  (string)_env('IRANPAYAMAK_LINE_NUMBER', ''));

// Payment Gateway (ZarinPal)
_cfg('ZARINPAL_MERCHANT', (string)_env('ZARINPAL_MERCHANT', ''));
_cfg('ZARINPAL_SANDBOX',  (bool)_env('ZARINPAL_SANDBOX', false));
_cfg('SITE_URL',          rtrim((string)_env('SITE_URL', 'https://tabadolchi.ir'), '/'));
_cfg('SITE_NAME',         (string)_env('SITE_NAME', 'تبادل‌چی'));

_cfg('UPLOAD_DIR', dirname(__DIR__) . '/uploads/');
_cfg('UPLOAD_URL', '/uploads/');
_cfg('INSTALL_SECRET', (string)_env('INSTALL_SECRET', ''));
