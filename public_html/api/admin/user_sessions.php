<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin  = requireAdmin('users.sessions');
$userId = (int)($_GET['userId'] ?? 0);
$target = DB::row('SELECT id, is_admin, admin_role FROM users WHERE id=? LIMIT 1', [$userId]);
if (!$target) fail('کاربر یافت نشد', 404);
if (Security::roleOf($target) === 'super_admin' && !Security::isSuperAdmin($admin)) {
    fail('ابطال نشست‌های مدیر کل فقط توسط مدیر کل مجاز است', 403);
}

$sessionId = (int)input('session_id', 0);
$all       = (bool)input('all', false);
$now       = date('Y-m-d H:i:s');

if ($all) {
    $n = DB::run('UPDATE user_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', [$now, $userId])->rowCount();
    Security::audit((int)$admin['id'], 'user.sessions_revoke_all', 'user', $userId, ['count' => $n]);
    ok(['revoked' => $n]);
}
if ($sessionId <= 0) fail('شناسه نشست الزامی است');
$n = DB::run('UPDATE user_sessions SET revoked_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL', [$now, $sessionId, $userId])->rowCount();
if ($n === 0) fail('نشست یافت نشد یا قبلاً باطل شده است', 404);
Security::audit((int)$admin['id'], 'user.session_revoke', 'user', $userId, ['session_id' => $sessionId]);
ok(['revoked' => 1]);
