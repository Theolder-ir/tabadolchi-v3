<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (!in_array(method(), ['PATCH', 'POST'], true)) fail('متد نامعتبر', 405);
$admin   = requireAdmin('settings.manage');
$updates = body();
if (!$updates) fail('هیچ تنظیمی ارسال نشد');

// قواعد اعتبارسنجی هر کلید: [نوع, حداقل, حداکثر]
$rules = [
    'ad_fee'              => ['int', 0, 100000000],
    'pin_price'           => ['int', 0, 100000000],
    'urgent_price'        => ['int', 0, 100000000],
    'push_price'          => ['int', 0, 100000000],
    'min_withdraw'        => ['int', 0, 1000000000],
    'max_withdraw'        => ['int', 0, 1000000000],
    'min_charge'          => ['int', 1000, 1000000000],
    'max_charge'          => ['int', 1000, 1000000000],
    'platform_commission' => ['int', 0, 50],
    'referral_reward'     => ['int', 0, 100000000],
    'otp_ttl_seconds'     => ['int', 60, 600],
    'vip_basic_price'     => ['int', 0, 100000000],
    'vip_pro_price'       => ['int', 0, 100000000],
    'vip_biz_price'       => ['int', 0, 100000000],
    'maintenance_mode'    => ['bool'],
    'maintenance_message' => ['text', 0, 300],
    'site_name'           => ['text', 1, 80],
    'site_url'            => ['url'],
    'zarinpal_merchant'   => ['secret'],
];

$clean = [];
foreach ($updates as $key => $value) {
    if (!isset($rules[$key])) continue;
    $r = $rules[$key];
    $v = is_bool($value) ? ($value ? '1' : '0') : trim((string)$value);
    switch ($r[0]) {
        case 'int':
            if (!preg_match('/^\d+$/', $v)) fail("مقدار «$key» باید عدد صحیح نامنفی باشد");
            if ((int)$v < $r[1] || (int)$v > $r[2]) fail("مقدار «$key» خارج از محدوده مجاز است");
            $v = (string)(int)$v;
            break;
        case 'bool':
            $v = in_array(strtolower($v), ['1', 'true', 'on', 'yes'], true) ? '1' : '0';
            break;
        case 'text':
            $v = mb_substr(strip_tags($v), 0, $r[2]);
            if (mb_strlen($v) < $r[1]) fail("مقدار «$key» نمی‌تواند خالی باشد");
            break;
        case 'url':
            if (!preg_match('#^https?://[a-z0-9.\-:]+(/.*)?$#i', $v)) fail('آدرس سایت معتبر نیست');
            $v = rtrim($v, '/');
            break;
        case 'secret':
            admDemand($admin, 'settings.secrets');
            if ($v !== '' && !preg_match('/^[A-Za-z0-9\-]{20,64}$/', $v)) fail('مرچنت‌کد زرین‌پال معتبر نیست');
            break;
    }
    $clean[$key] = $v;
}
if (!$clean) fail('هیچ کلید مجازی برای ذخیره ارسال نشد');

$mn = $clean['min_withdraw'] ?? getSetting('min_withdraw');
$mx = $clean['max_withdraw'] ?? getSetting('max_withdraw');
if ($mn !== null && $mx !== null && (int)$mn > (int)$mx) fail('حداقل برداشت نمی‌تواند از حداکثر بیشتر باشد');
$mn = $clean['min_charge'] ?? getSetting('min_charge');
$mx = $clean['max_charge'] ?? getSetting('max_charge');
if ($mn !== null && $mx !== null && (int)$mn > (int)$mx) fail('حداقل شارژ نمی‌تواند از حداکثر بیشتر باشد');

$changed = [];
foreach ($clean as $key => $newVal) {
    $cur = DB::row('SELECT `value`, version FROM settings WHERE `key`=? LIMIT 1', [$key]);
    $oldVal = $cur['value'] ?? null;
    if ($oldVal === $newVal) continue;

    $nextVer = (int)($cur['version'] ?? 0) + 1;
    if ($cur) {
        DB::run('UPDATE settings SET `value`=?, version=? WHERE `key`=?', [$newVal, $nextVer, $key]);
    } else {
        DB::run('INSERT INTO settings (`key`, `value`, version) VALUES (?,?,1)', [$key, $newVal]);
        $nextVer = 1;
    }
    $isSecret = $rules[$key][0] === 'secret';
    try {
        DB::run(
            'INSERT INTO settings_history (setting_key, old_value, new_value, version, changed_by, created_at) VALUES (?,?,?,?,?,?)',
            [$key, $isSecret ? '****' : $oldVal, $isSecret ? '****' : $newVal, $nextVer, $admin['id'], date('Y-m-d H:i:s')]
        );
    } catch (Throwable $e) {}

    $changed[$key] = $isSecret ? ['changed' => true, 'version' => $nextVer] : ['from' => $oldVal, 'to' => $newVal, 'version' => $nextVer];
}

// همگام‌سازی قیمت‌های جدول vip_plans در صورت تغییر
try {
    if (isset($changed['vip_basic_price'])) DB::run("UPDATE vip_plans SET price=? WHERE code='basic'", [(int)$clean['vip_basic_price']]);
    if (isset($changed['vip_pro_price']))   DB::run("UPDATE vip_plans SET price=? WHERE code='pro'",   [(int)$clean['vip_pro_price']]);
    if (isset($changed['vip_biz_price']))   DB::run("UPDATE vip_plans SET price=? WHERE code='biz'",   [(int)$clean['vip_biz_price']]);
} catch (Throwable $e) {}

if ($changed) Security::audit((int)$admin['id'], 'settings.update', 'settings', null, $changed);
ok(['changed' => $changed]);
