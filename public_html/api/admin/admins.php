<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$m     = method();
$admin = requireAdmin('admins.manage');
$reason = mb_substr(trim((string)input('reason', '')), 0, 300);

/* ── لغو نقش مدیریتی: DELETE /admin/admins/{id} ── */
if ($m === 'DELETE') {
    $uid    = (int)($_GET['userId'] ?? 0);
    $target = DB::row('SELECT * FROM users WHERE id=? LIMIT 1', [$uid]);
    if (!$target) fail('کاربر یافت نشد', 404);
    if (Security::roleOf($target) === '') fail('این کاربر نقش مدیریتی ندارد', 409);
    ok(admApplyRole($admin, $target, null, $reason));
}

/* ── اعطا یا تغییر نقش: POST /admin/admins {user_id | phone, role} ── */
if ($m !== 'POST') fail('متد نامعتبر', 405);
$uid   = (int)input('user_id', 0);
$phone = preg_replace('/\D/', '', (string)input('phone', ''));
$role  = trim((string)input('role', ''));

if ($uid > 0) {
    $target = DB::row('SELECT * FROM users WHERE id=? LIMIT 1', [$uid]);
} elseif ($phone !== '') {
    if (str_starts_with($phone, '98') && strlen($phone) === 12) $phone = '0' . substr($phone, 2);
    if (!preg_match('/^09\d{9}$/', $phone)) fail('شماره موبایل معتبر نیست');
    $target = DB::row('SELECT * FROM users WHERE phone=? LIMIT 1', [$phone]);
} else {
    fail('شناسه کاربر یا شماره موبایل الزامی است');
}
if (!$target) fail('کاربری با این مشخصات یافت نشد؛ کاربر باید ابتدا یک‌بار وارد سامانه شده باشد', 404);
if ($role === '' || $role === 'none') fail('نقش الزامی است');
if ($target['status'] === 'blocked') fail('امکان اعطای نقش به کاربر مسدود وجود ندارد', 409);

ok(admApplyRole($admin, $target, $role, $reason));
