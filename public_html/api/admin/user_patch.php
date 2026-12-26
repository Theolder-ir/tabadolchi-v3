<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (!in_array(method(), ['PATCH', 'POST'], true)) fail('متد نامعتبر', 405);
$admin  = requireAdmin();
$userId = (int)($_GET['userId'] ?? 0);

$target = DB::row('SELECT * FROM users WHERE id=? LIMIT 1', [$userId]);
if (!$target) fail('کاربر یافت نشد', 404);

$actorSuper = Security::isSuperAdmin($admin);
$targetRole = Security::roleOf($target);
$reason     = mb_substr(trim((string)input('reason', '')), 0, 300);

$adjust  = input('adjust_balance');
$status  = input('status');
$level   = input('level');
$rep     = input('reputation');
$note    = input('admin_internal_note');
$newRole = input('admin_role');
$isAdmin = input('is_admin');

$hasAdjust = $adjust !== null && $adjust !== '' && (int)$adjust !== 0;
$hasEdit   = $level !== null || $rep !== null || $note !== null;
$hasRole   = $newRole !== null || $isAdmin !== null;
if (!$hasAdjust && $status === null && !$hasEdit && !$hasRole) fail('هیچ تغییری ارسال نشد');

/* ── ۱. بررسی همه مجوزها پیش از هر تغییر ── */
if ($hasAdjust) admDemand($admin, 'users.balance_adjust');
if ($status !== null) admDemand($admin, 'users.block');
if ($hasEdit) admDemand($admin, 'users.edit');
if ($hasRole) admDemand($admin, 'admins.manage');

if ((int)$admin['id'] === $userId) {
    Security::audit((int)$admin['id'], 'security.self_edit_blocked', 'user', $userId);
    fail('شما نمی‌توانید وضعیت، موجودی یا سطح دسترسی حساب خودتان را تغییر دهید', 403);
}
if ($targetRole === 'super_admin' && !$actorSuper) {
    Security::audit((int)$admin['id'], 'security.illegal_super_admin_edit', 'user', $userId);
    fail('فقط مدیر کل مجاز به ویرایش حساب یک مدیر کل است', 403);
}

/* ── ۲. اعتبارسنجی ورودی‌ها ── */
$fields = [];
$vals   = [];
$changes = [];

if ($status !== null) {
    if (!in_array($status, ['active', 'blocked', 'pending', 'restricted'], true)) fail('وضعیت نامعتبر است');
    if ($status !== 'active' && $targetRole === 'super_admin' && admActiveSuperAdmins($userId) < 1) {
        fail('مسدودسازی آخرین مدیر کل فعال مجاز نیست', 409);
    }
    if ($status !== 'active' && mb_strlen($reason) < 3) fail('برای مسدود/محدودسازی، ثبت دلیل الزامی است');
    $fields[] = 'status=?';
    $vals[]   = $status;
    $changes['status'] = ['from' => $target['status'], 'to' => $status];
}
if ($level !== null) {
    if (!in_array($level, ['Bronze', 'Silver', 'Gold', 'Diamond'], true)) fail('سطح کاربری نامعتبر است');
    $fields[] = 'level=?';
    $vals[]   = $level;
    $changes['level'] = $level;
}
if ($rep !== null) {
    if (!is_numeric($rep)) fail('امتیاز اعتبار باید عدد باشد');
    $repVal   = max(0, min(100, (int)$rep));
    $fields[] = 'reputation=?';
    $vals[]   = $repVal;
    $changes['reputation'] = $repVal;
}
if ($note !== null) {
    $fields[] = 'admin_internal_note=?';
    $vals[]   = mb_substr(trim((string)$note), 0, 500);
    $changes['admin_internal_note'] = true;
}
$delta = 0;
if ($hasAdjust) {
    if (!is_numeric($adjust) || abs((int)$adjust) > 1000000000) fail('مبلغ اصلاحی نامعتبر است');
    if (mb_strlen($reason) < 3) fail('برای اصلاح موجودی، ثبت دلیل مستند در گزارش حسابرسی الزامی است');
    $delta = (int)$adjust;
}

/* ── ۳. اعمال تغییرات ── */
$result = ['message' => 'اطلاعات کاربر با موفقیت بروزرسانی شد'];

// نقش ابتدا اعمال می‌شود چون بیشترین قواعد رد را دارد (جلوگیری از تغییر ناقص)
if ($hasRole) {
    $revoke = $newRole === 'none' || $newRole === '' || ($newRole === null && !$isAdmin);
    $roleSlug = $revoke ? null : (string)($newRole ?: 'operations');
    $result['role'] = admApplyRole($admin, $target, $roleSlug, $reason);
}

if ($fields) {
    $vals[] = $userId;
    DB::run('UPDATE users SET ' . implode(', ', $fields) . ' WHERE id=?', $vals);
    if ($status === 'blocked') {
        try {
            DB::run('UPDATE user_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', [date('Y-m-d H:i:s'), $userId]);
        } catch (Throwable $e) {}
    }
    Security::audit((int)$admin['id'], $status !== null ? 'user.status_change' : 'user.admin_patch', 'user', $userId, $changes, $reason);
}

if ($hasAdjust) {
    try {
        DB::begin();
        $w = Ledger::lockUserWallet($userId);
        $newBal = $w['balance'] + $delta;
        if ($newBal < 0) {
            DB::rollback();
            fail('موجودی کاربر نمی‌تواند منفی شود');
        }
        DB::run('UPDATE users SET balance=? WHERE id=?', [$newBal, $userId]);
        Ledger::recordTransaction([
            'user_id'         => $userId,
            'type'            => 'adjustment',
            'amount'          => $delta,
            'balance_before'  => $w['balance'],
            'balance_after'   => $newBal,
            'locked_before'   => $w['locked'],
            'locked_after'    => $w['locked'],
            'reference_type'  => 'admin_adjustment',
            'reference_id'    => (int)$admin['id'],
            'idempotency_key' => 'adj_' . $userId . '_' . time() . '_' . bin2hex(random_bytes(3)),
            'description'     => 'تراکنش اصلاحی مدیریت: ' . $reason,
            'status'          => 'done',
            'actor_id'        => (int)$admin['id'],
        ]);
        Security::audit((int)$admin['id'], 'user.wallet_adjustment', 'user', $userId, ['delta' => $delta, 'balance_after' => $newBal], $reason);
        DB::commit();
        $result['balance_after'] = $newBal;
    } catch (Throwable $e) {
        DB::rollback();
        fail('خطا در ثبت تراکنش اصلاحی', 500);
    }
}

ok($result);
