<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$curHash = JWT::hashToken(bearerToken());

if (method() === 'DELETE' || method() === 'POST') {
    $sessionId = (int)(input('session_id') ?? $_GET['sessionId'] ?? 0);
    if ($sessionId <= 0) fail('شناسه نشست نامعتبر است');
    DB::run('UPDATE user_sessions SET revoked_at=? WHERE id=? AND user_id=?', [date('Y-m-d H:i:s'), $sessionId, $user['id']]);
    Security::audit((int)$user['id'], 'user.revoke_session', 'session', $sessionId);
    ok(['message' => 'نشست موردنظر با موفقیت خاتمه یافت']);
}

$sessions = DB::rows(
    'SELECT id, device_label, ip_address, last_active_at, created_at, (token_hash = ?) AS is_current
     FROM user_sessions
     WHERE user_id=? AND revoked_at IS NULL AND expires_at > ?
     ORDER BY last_active_at DESC',
    [$curHash, $user['id'], date('Y-m-d H:i:s')]
);
ok(['data' => $sessions]);
