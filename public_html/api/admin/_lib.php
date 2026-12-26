<?php
/**
 * تبادل‌چی v3 — توابع مشترک پنل مدیریت (فقط برای include؛ مسیر API ندارد)
 */
if (!defined('TBD_ADMIN_LIB')) {
define('TBD_ADMIN_LIB', 1);

require_once __DIR__ . '/../../core/helpers.php';

/** ادمین با حداقل یکی از مجوزهای داده‌شده */
function admRequireAny(array $perms): array {
    $admin = requireAdmin();
    foreach ($perms as $p) {
        if (Security::hasPermission($admin, $p)) return $admin;
    }
    Security::audit((int)$admin['id'], 'admin.permission_denied', 'permission', implode('|', $perms));
    fail('شما مجوز لازم («' . implode('» یا «', $perms) . '») برای این بخش را ندارید', 403);
}

function admCan(array $admin, string $perm): bool {
    return Security::hasPermission($admin, $perm);
}

/** بررسی مجوز روی ادمینی که قبلاً احراز شده است */
function admDemand(array $admin, string $perm): void {
    if (!Security::hasPermission($admin, $perm)) {
        Security::audit((int)$admin['id'], 'admin.permission_denied', 'permission', $perm);
        fail('شما مجوز لازم («' . $perm . '») برای انجام این عملیات را ندارید', 403);
    }
}

function admMaskRow(array $admin, ?array $row, array $fields = ['phone']): ?array {
    if ($row === null) return null;
    return Security::maskPhones($admin, [$row], $fields)[0];
}

function admMaskSheba(?string $s): ?string {
    if ($s === null || $s === '') return $s;
    return substr($s, 0, 4) . str_repeat('*', max(4, strlen($s) - 8)) . substr($s, -4);
}

function admValidDate(?string $d): ?string {
    $d = trim((string)$d);
    if ($d === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) return null;
    [$y, $m, $dd] = array_map('intval', explode('-', $d));
    return checkdate($m, $dd, $y) ? $d : null;
}

/** شرط جستجوی شماره: بدون users.view_phone فقط تطابق کامل */
function admPhoneSearch(array $admin, string $col, string $q): array {
    return admCan($admin, 'users.view_phone') ? ["$col LIKE ?", "%$q%"] : ["$col = ?", $q];
}

/** تعداد مدیران کل فعال (به‌جز یک شناسه اختیاری) */
function admActiveSuperAdmins(?int $excludeId = null): int {
    $sql = "SELECT COUNT(*) FROM users WHERE status='active' AND (admin_role='super_admin' OR (is_admin=1 AND (admin_role IS NULL OR admin_role='')))";
    $params = [];
    if ($excludeId !== null) {
        $sql .= ' AND id<>?';
        $params[] = $excludeId;
    }
    return (int)DB::val($sql, $params);
}

/** آیا نقش در سیستم وجود دارد؟ */
function admRoleExists(string $slug): bool {
    if (isset(Security::rolePermissionsMap()[$slug])) return true;
    try {
        return (bool)DB::val('SELECT slug FROM roles WHERE slug=? LIMIT 1', [$slug]);
    } catch (Throwable $e) {
        return false;
    }
}

/** مجوزهای اعطاشدنی باید زیرمجموعه مجوزهای اعطاکننده باشد (به‌جز مدیر کل) */
function admAssertCanGrant(array $admin, array $perms): void {
    if (Security::isSuperAdmin($admin)) return;
    $mine = Security::getUserPermissions($admin);
    foreach ($perms as $p) {
        if ($p === '*' || !Security::permsAllow($mine, $p)) {
            Security::audit((int)$admin['id'], 'security.privilege_escalation_blocked', 'permission', $p);
            fail('شما نمی‌توانید مجوزی («' . $p . '») را اعطا کنید که خودتان ندارید', 403);
        }
    }
}

/**
 * اعطا/تغییر/لغو نقش مدیریتی — تمام قواعد امنیتی در یک‌جا
 * $newRole === null → لغو دسترسی مدیریتی
 */
function admApplyRole(array $admin, array $target, ?string $newRole, string $reason = ''): array {
    admDemand($admin, 'admins.manage');
    $targetId   = (int)$target['id'];
    $actorSuper = Security::isSuperAdmin($admin);
    $targetRole = Security::roleOf($target);

    if ((int)$admin['id'] === $targetId) {
        Security::audit((int)$admin['id'], 'security.self_role_change_blocked', 'user', $targetId, ['attempted_role' => $newRole]);
        fail('شما نمی‌توانید نقش مدیریتی حساب خودتان را تغییر دهید', 403);
    }
    if ($targetRole === 'super_admin' && !$actorSuper) {
        Security::audit((int)$admin['id'], 'security.illegal_super_admin_edit', 'user', $targetId);
        fail('فقط مدیر کل مجاز به تغییر نقش یک مدیر کل است', 403);
    }
    if ($newRole !== null) {
        $newRole = preg_replace('/[^a-z0-9_]/', '', strtolower($newRole));
        if ($newRole === '' || !admRoleExists($newRole)) fail('نقش انتخاب‌شده معتبر نیست');
        if ($newRole === 'super_admin' && !$actorSuper) {
            Security::audit((int)$admin['id'], 'security.unauthorized_role_change', 'user', $targetId, ['attempted_role' => $newRole]);
            fail('فقط مدیر کل مجاز به اعطای نقش مدیر کل است', 403);
        }
        admAssertCanGrant($admin, Security::permissionsForRole($newRole));
    }
    // هرگز آخرین مدیر کل فعال حذف نشود
    if ($targetRole === 'super_admin' && $newRole !== 'super_admin' && admActiveSuperAdmins($targetId) < 1) {
        fail('حذف یا تغییر نقش آخرین مدیر کل فعال مجاز نیست', 409);
    }

    if ($newRole === null) {
        DB::run('UPDATE users SET is_admin=0, admin_role=NULL WHERE id=?', [$targetId]);
        Security::audit((int)$admin['id'], 'admin.role_revoke', 'user', $targetId, ['from' => $targetRole ?: null], $reason);
    } else {
        DB::run('UPDATE users SET is_admin=1, admin_role=? WHERE id=?', [$newRole, $targetId]);
        Security::audit((int)$admin['id'], 'admin.role_assign', 'user', $targetId, ['from' => $targetRole ?: null, 'to' => $newRole], $reason);
        if ($targetRole !== $newRole) {
            notify($targetId, 'info', 'تغییر دسترسی مدیریتی', 'نقش مدیریتی حساب شما بروزرسانی شد.', 'system');
        }
    }
    return ['user_id' => $targetId, 'admin_role' => $newRole];
}

/** محافظت از سلول CSV در برابر Formula Injection */
function admCsvCell($v): string {
    $v = (string)($v ?? '');
    if ($v !== '' && in_array($v[0], ['=', '+', '-', '@', "\t", "\r"], true) && !is_numeric($v)) {
        $v = "'" . $v;
    }
    return $v;
}

function admSendCsv(string $name, array $header, iterable $rows): void {
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="' . $name . '-' . date('Ymd-His') . '.csv"');
    header('Cache-Control: no-store');
    echo "\xEF\xBB\xBF";
    $out = fopen('php://output', 'w');
    fputcsv($out, $header);
    foreach ($rows as $r) {
        fputcsv($out, array_map('admCsvCell', $r));
    }
    fclose($out);
    exit;
}

}
