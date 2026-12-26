<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('system.health');
$root  = dirname(__DIR__, 2);
$checks = [];
$add = function (string $key, string $title, string $status, string $detail) use (&$checks) {
    $checks[] = ['key' => $key, 'title' => $title, 'status' => $status, 'detail' => $detail];
};

/* PHP */
$phpOk = version_compare(PHP_VERSION, '8.0.0', '>=');
$add('php_version', 'نسخه PHP', $phpOk ? 'ok' : 'error', PHP_VERSION . ($phpOk ? '' : ' — حداقل PHP 8.0 لازم است'));
$missing = [];
foreach (['pdo_mysql', 'mbstring', 'curl', 'json', 'openssl', 'fileinfo', 'gd'] as $ext) {
    if (!extension_loaded($ext)) $missing[] = $ext;
}
$add('php_extensions', 'افزونه‌های PHP', $missing ? (in_array('gd', $missing, true) && count($missing) === 1 ? 'warn' : 'error') : 'ok',
    $missing ? 'ناموجود: ' . implode('، ', $missing) : 'همه افزونه‌های لازم فعال است');

/* Database */
$dbInfo = ['ok' => false];
try {
    $t0 = microtime(true);
    $ver = (string)DB::val('SELECT VERSION()');
    $ms  = round((microtime(true) - $t0) * 1000, 1);
    $dbInfo = ['ok' => true, 'version' => $ver, 'latency_ms' => $ms];
    $add('db', 'اتصال پایگاه داده', $ms > 200 ? 'warn' : 'ok', $ver . ' — ' . $ms . 'ms');
} catch (Throwable $e) {
    $add('db', 'اتصال پایگاه داده', 'error', 'اتصال برقرار نشد');
}

/* Migrations */
$applied = [];
$pending = [];
try {
    $applied = array_column(DB::rows('SELECT version, description, applied_at FROM schema_migrations ORDER BY applied_at ASC'), null, 'version');
} catch (Throwable $e) {}
foreach (glob($root . '/database/migrations/*.sql') ?: [] as $f) {
    $base = basename($f);
    if (!preg_match('/^(\d{3})_/', $base, $mm)) continue;
    $num = str_pad($mm[1], 6, '0', STR_PAD_LEFT);
    $found = false;
    foreach ($applied as $v => $_) {
        if (str_contains($v, '_' . $num . '_')) { $found = true; break; }
    }
    if (!$found) $pending[] = $base;
}
$add('migrations', 'مهاجرت‌های پایگاه داده', $pending ? 'error' : 'ok',
    $pending ? 'اجرا نشده: ' . implode('، ', $pending) : count($applied) . ' مهاجرت اعمال شده است');

/* Uploads */
$up = defined('UPLOAD_DIR') ? UPLOAD_DIR : $root . '/uploads/';
$writable = is_dir($up) && is_writable($up);
$add('uploads', 'پوشه آپلود قابل نوشتن', $writable ? 'ok' : 'error', $writable ? 'uploads/ قابل نوشتن است' : 'uploads/ وجود ندارد یا قابل نوشتن نیست');

/* Config & security */
$add('dev_mode', 'حالت توسعه (DEV_MODE)', DEV_MODE ? 'warn' : 'ok',
    DEV_MODE ? 'DEV_MODE فعال است — کد OTP در پاسخ API برمی‌گردد و پیامک ارسال نمی‌شود. در محیط عملیاتی خاموش کنید.' : 'غیرفعال');
$add('app_env', 'محیط اجرا (APP_ENV)', APP_ENV === 'production' ? 'ok' : 'warn', APP_ENV);
$jwtLen = strlen((string)JWT_SECRET);
$add('jwt_secret', 'کلید امضای JWT', $jwtLen >= 32 ? 'ok' : 'error', $jwtLen >= 32 ? 'طول کافی' : 'کلید JWT کوتاه یا خالی است');
$sms = defined('IRANPAYAMAK_API_KEY') && IRANPAYAMAK_API_KEY !== '';
$add('sms', 'سرویس پیامک', $sms ? 'ok' : (DEV_MODE ? 'warn' : 'error'), $sms ? 'کلید API تنظیم شده' : 'کلید API سرویس پیامک تنظیم نشده');
$merchant = (string)getSetting('zarinpal_merchant', ZARINPAL_MERCHANT);
$merchantOk = $merchant !== '' && !preg_match('/^X+-/', $merchant);
$add('zarinpal', 'درگاه زرین‌پال', $merchantOk ? 'ok' : 'warn', $merchantOk ? (ZARINPAL_SANDBOX ? 'تنظیم شده (Sandbox)' : 'تنظیم شده') : 'مرچنت‌کد واقعی تنظیم نشده است');
$add('display_errors', 'نمایش خطاهای PHP', ini_get('display_errors') && ini_get('display_errors') !== '0' && !DEV_MODE ? 'warn' : 'ok',
    'display_errors=' . (ini_get('display_errors') ?: '0'));

/* Dangerous files */
$danger = [];
foreach (['api_debug.php', 'm.php', 'database/m.php', 'database/install.php', 'phpinfo.php', 'info.php', 'test.php', 'adminer.php', '.env.bak', 'core/config.local.php.bak'] as $df) {
    if (file_exists($root . '/' . $df)) $danger[] = $df;
}
$add('dangerous_files', 'فایل‌های خطرناک روی سرور', $danger ? 'error' : 'ok',
    $danger ? 'حذف کنید: ' . implode('، ', $danger) : 'هیچ فایل خطرناکی یافت نشد');
$installLock = file_exists($root . '/database/.installed.lock');
if (file_exists($root . '/database/install.php')) {
    $add('install_lock', 'قفل نصب‌کننده', $installLock ? 'warn' : 'error', $installLock ? 'نصب‌کننده قفل است ولی فایل آن هنوز موجود است' : 'نصب‌کننده بدون قفل قابل اجراست!');
}

/* Maintenance & disk */
$maint = (string)getSetting('maintenance_mode', '0') === '1';
$add('maintenance', 'حالت تعمیر', $maint ? 'warn' : 'ok', $maint ? 'فعال — کاربران پیام تعمیرات می‌بینند' : 'غیرفعال');
$free = @disk_free_space($root);
$total = @disk_total_space($root);
if ($free !== false && $total) {
    $pct = round($free / $total * 100, 1);
    $add('disk', 'فضای دیسک', $pct < 10 ? 'error' : ($pct < 20 ? 'warn' : 'ok'), round($free / 1073741824, 1) . ' GB آزاد (' . $pct . '٪)');
}

$summary = ['ok' => 0, 'warn' => 0, 'error' => 0];
foreach ($checks as $c) $summary[$c['status']]++;

ok([
    'checks'   => $checks,
    'summary'  => $summary,
    'php'      => ['version' => PHP_VERSION, 'sapi' => PHP_SAPI, 'memory_limit' => ini_get('memory_limit'), 'upload_max_filesize' => ini_get('upload_max_filesize')],
    'db'       => $dbInfo,
    'migrations' => ['applied' => array_values($applied), 'pending' => $pending],
    'dangerous_files' => $danger,
    'dev_mode' => (bool)DEV_MODE,
    'maintenance_mode' => $maint,
    'maintenance_message' => (string)getSetting('maintenance_message', ''),
    'server_time' => date('Y-m-d H:i:s'),
]);
