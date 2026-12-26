<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('settings.view');
$rows  = DB::rows('SELECT `key`, `value`, version, updated_at FROM settings');
$cfg   = array_column($rows, 'value', 'key');

// کلیدهای محرمانه: فقط با مجوز settings.secrets به‌طور کامل ارسال می‌شوند
$secretKeys = ['zarinpal_merchant'];
$canSecrets = admCan($admin, 'settings.secrets');
foreach ($secretKeys as $sk) {
    if (!isset($cfg[$sk])) continue;
    $v = (string)$cfg[$sk];
    $cfg[$sk . '_masked'] = $v === '' ? '' : (strlen($v) > 8 ? substr($v, 0, 4) . '****-****-****-' . substr($v, -4) : '********');
    if (!$canSecrets) unset($cfg[$sk]);
}

$history = [];
try {
    $history = DB::rows(
        'SELECT h.id, h.setting_key, h.old_value, h.new_value, h.version, h.changed_by, h.created_at, u.name admin_name
         FROM settings_history h LEFT JOIN users u ON u.id=h.changed_by ORDER BY h.id DESC LIMIT 20'
    );
    if (!$canSecrets) {
        foreach ($history as &$h) {
            if (in_array($h['setting_key'], $secretKeys, true)) { $h['old_value'] = '****'; $h['new_value'] = '****'; }
        }
        unset($h);
    }
} catch (Throwable $e) {}

ok(array_merge($cfg, [
    'history' => $history,
    'can'     => [
        'manage'  => admCan($admin, 'settings.manage'),
        'secrets' => $canSecrets,
        'vip'     => admCan($admin, 'vip.manage'),
    ],
]));
