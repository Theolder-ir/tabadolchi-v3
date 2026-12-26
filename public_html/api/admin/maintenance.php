<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin   = requireAdmin('settings.manage');
$enabled = input('enabled');
if ($enabled === null) fail('مقدار enabled الزامی است');
$enabled = filter_var($enabled, FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
$message = input('message');
$now = date('Y-m-d H:i:s');

$set = function (string $key, string $val) use ($admin, $now) {
    $cur = DB::row('SELECT `value`, version FROM settings WHERE `key`=? LIMIT 1', [$key]);
    if ($cur && $cur['value'] === $val) return false;
    $ver = (int)($cur['version'] ?? 0) + 1;
    if ($cur) DB::run('UPDATE settings SET `value`=?, version=? WHERE `key`=?', [$val, $ver, $key]);
    else      DB::run('INSERT INTO settings (`key`, `value`, version) VALUES (?,?,1)', [$key, $val]);
    try {
        DB::run('INSERT INTO settings_history (setting_key, old_value, new_value, version, changed_by, created_at) VALUES (?,?,?,?,?,?)',
            [$key, $cur['value'] ?? null, $val, $ver, $admin['id'], $now]);
    } catch (Throwable $e) {}
    return true;
};

$changed = $set('maintenance_mode', $enabled);
if ($message !== null) {
    $changed = $set('maintenance_message', mb_substr(strip_tags(trim((string)$message)), 0, 300)) || $changed;
}
Security::audit((int)$admin['id'], $enabled === '1' ? 'system.maintenance_on' : 'system.maintenance_off', 'settings', 'maintenance_mode', ['enabled' => $enabled === '1']);
ok(['maintenance_mode' => $enabled === '1', 'changed' => $changed]);
