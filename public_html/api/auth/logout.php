<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);

$user  = requireAuth();
$token = bearerToken();
$all   = (bool)input('all_devices', false);
$now   = date('Y-m-d H:i:s');

try {
    if ($all) {
        DB::run('UPDATE user_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', [$now, $user['id']]);
        Security::audit((int)$user['id'], 'auth.logout_all', 'user', $user['id']);
    } elseif ($token !== '') {
        DB::run('UPDATE user_sessions SET revoked_at=? WHERE token_hash=?', [$now, JWT::hashToken($token)]);
        Security::audit((int)$user['id'], 'auth.logout', 'user', $user['id']);
    }
} catch (Throwable $e) {
    // Ignore if user_sessions not migrated
}

ok(['message' => 'خروج با موفقیت انجام شد']);
