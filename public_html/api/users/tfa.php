<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user    = requireAuth();
$enabled = (bool)input('enabled');
$pin     = trim((string)input('pin', ''));
$curPin  = trim((string)input('current_pin', ''));

if ($enabled) {
    if (!preg_match('/^\d{4,8}$/', $pin)) {
        fail('برای فعال‌سازی تایید دومرحله‌ای، یک رمز امنیتی ۴ تا ۸ رقمی تعیین کنید');
    }
    $hash = password_hash($pin, PASSWORD_DEFAULT);
    DB::run('UPDATE users SET tfa_enabled=1, tfa_pin_hash=? WHERE id=?', [$hash, $user['id']]);
    Security::audit((int)$user['id'], 'user.tfa_enable', 'user', $user['id']);
    ok(['tfa_enabled' => true, 'message' => 'احراز هویت دومرحله‌ای با رمز امنیتی فعال شد']);
} else {
    if (!empty($user['tfa_pin_hash']) && $curPin !== '' && !password_verify($curPin, $user['tfa_pin_hash'])) {
        fail('رمز امنیتی فعلی اشتباه است', 401);
    }
    DB::run('UPDATE users SET tfa_enabled=0, tfa_pin_hash=NULL WHERE id=?', [$user['id']]);
    Security::audit((int)$user['id'], 'user.tfa_disable', 'user', $user['id']);
    ok(['tfa_enabled' => false, 'message' => 'احراز هویت دومرحله‌ای غیرفعال شد']);
}
