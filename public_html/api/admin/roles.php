<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$m     = method();
$slugP = isset($_GET['slug']) ? (string)$_GET['slug'] : null;

/** اعتبارسنجی آرایه مجوزها در برابر کاتالوگ */
function rolesCleanPerms($perms): array {
    if (!is_array($perms)) fail('فهرست مجوزها باید آرایه باشد');
    $valid = Security::allPermissionKeys();
    $out = [];
    foreach ($perms as $p) {
        $p = (string)$p;
        if (!in_array($p, $valid, true)) fail('مجوز نامعتبر: ' . mb_substr($p, 0, 60));
        $out[] = $p;
    }
    return array_values(array_unique($out));
}

function rolesSavePerms(string $slug, array $perms): void {
    DB::run('DELETE FROM role_permissions WHERE role_slug=?', [$slug]);
    foreach ($perms as $p) {
        DB::run('INSERT INTO role_permissions (role_slug, permission_key) VALUES (?,?)', [$slug, $p]);
    }
    Security::clearPermissionCache();
}

function rolesGuardEdit(array $admin, string $slug): void {
    if ($slug === 'super_admin') fail('نقش مدیر کل قابل ویرایش نیست', 403);
    if (!Security::isSuperAdmin($admin) && Security::roleOf($admin) === $slug) {
        Security::audit((int)$admin['id'], 'security.self_role_edit_blocked', 'role', $slug);
        fail('شما نمی‌توانید نقشی را که خودتان دارید ویرایش کنید', 403);
    }
}

/* ── ایجاد نقش (یا ذخیره سازگار با نسخه قبل) ── */
if ($m === 'POST' && $slugP === null) {
    $admin = requireAdmin('roles.manage');
    $slug  = preg_replace('/[^a-z0-9_]/', '', strtolower(trim((string)input('slug', ''))));
    $title = mb_substr(trim((string)input('title', '')), 0, 80);
    $desc  = mb_substr(trim((string)input('description', '')), 0, 250);
    $perms = rolesCleanPerms(input('permissions', []));
    if (strlen($slug) < 3 || strlen($slug) > 40) fail('شناسه نقش باید ۳ تا ۴۰ کاراکتر لاتین کوچک، عدد یا _ باشد');
    if ($title === '') fail('عنوان نقش الزامی است');
    rolesGuardEdit($admin, $slug);
    admAssertCanGrant($admin, $perms);

    $exists = DB::row('SELECT * FROM roles WHERE slug=? LIMIT 1', [$slug]);
    DB::begin();
    try {
        if ($exists) {
            DB::run('UPDATE roles SET title=?, description=?, updated_at=? WHERE slug=?', [$title, $desc, date('Y-m-d H:i:s'), $slug]);
        } else {
            DB::run('INSERT INTO roles (slug, title, description, is_system, created_at) VALUES (?,?,?,0,?)', [$slug, $title, $desc, date('Y-m-d H:i:s')]);
        }
        rolesSavePerms($slug, $perms);
        DB::commit();
    } catch (Throwable $e) {
        DB::rollback();
        fail('خطا در ذخیره نقش', 500);
    }
    Security::audit((int)$admin['id'], $exists ? 'rbac.role_update' : 'rbac.role_create', 'role', $slug, ['title' => $title, 'permissions' => $perms]);
    ok(['slug' => $slug, 'created' => !$exists], $exists ? 200 : 201);
}

/* ── ویرایش نقش ── */
if (($m === 'PATCH' || $m === 'PUT') && $slugP !== null) {
    $admin = requireAdmin('roles.manage');
    $slug  = $slugP;
    rolesGuardEdit($admin, $slug);
    $role = DB::row('SELECT * FROM roles WHERE slug=? LIMIT 1', [$slug]);
    if (!$role) fail('نقش یافت نشد', 404);

    $title = input('title');
    $desc  = input('description');
    $perms = input('permissions');
    $changes = [];
    if ($title !== null) {
        $title = mb_substr(trim((string)$title), 0, 80);
        if ($title === '') fail('عنوان نقش نمی‌تواند خالی باشد');
        $changes['title'] = $title;
    }
    if ($desc !== null) $changes['description'] = mb_substr(trim((string)$desc), 0, 250);
    if ($perms !== null) {
        $perms = rolesCleanPerms($perms);
        admAssertCanGrant($admin, $perms);
        // ادمین غیرمدیرکل نمی‌تواند مجوزی را که خودش ندارد از نقش حذف کند (حفظ یکپارچگی)
        if (!Security::isSuperAdmin($admin)) {
            $before = Security::permissionsForRole($slug);
            $mine   = Security::getUserPermissions($admin);
            foreach (array_diff($before, $perms) as $removed) {
                if (in_array($removed, Security::allPermissionKeys(), true) && !Security::permsAllow($mine, $removed)) {
                    fail('شما نمی‌توانید مجوز «' . $removed . '» را که خودتان ندارید تغییر دهید', 403);
                }
            }
        }
    }
    if (!$changes && $perms === null) fail('هیچ تغییری ارسال نشد');

    DB::begin();
    try {
        if ($changes) {
            $sets = [];
            $vals = [];
            foreach ($changes as $k => $v) { $sets[] = "$k=?"; $vals[] = $v; }
            $sets[] = 'updated_at=?';
            $vals[] = date('Y-m-d H:i:s');
            $vals[] = $slug;
            DB::run('UPDATE roles SET ' . implode(', ', $sets) . ' WHERE slug=?', $vals);
        }
        if ($perms !== null) rolesSavePerms($slug, $perms);
        DB::commit();
    } catch (Throwable $e) {
        DB::rollback();
        fail('خطا در ویرایش نقش', 500);
    }
    Security::audit((int)$admin['id'], 'rbac.role_update', 'role', $slug, $changes + ($perms !== null ? ['permissions' => $perms] : []));
    ok(['slug' => $slug]);
}

/* ── حذف نقش سفارشی ── */
if ($m === 'DELETE' && $slugP !== null) {
    $admin = requireAdmin('roles.manage');
    $slug  = $slugP;
    rolesGuardEdit($admin, $slug);
    $role = DB::row('SELECT * FROM roles WHERE slug=? LIMIT 1', [$slug]);
    if (!$role) fail('نقش یافت نشد', 404);
    if (!empty($role['is_system']) || isset(Security::rolePermissionsMap()[$slug])) fail('نقش‌های سیستمی قابل حذف نیستند', 403);
    $assigned = (int)DB::val('SELECT COUNT(*) FROM users WHERE admin_role=?', [$slug]);
    if ($assigned > 0) fail('این نقش به ' . $assigned . ' مدیر اختصاص دارد؛ ابتدا نقش آن‌ها را تغییر دهید', 409);
    DB::run('DELETE FROM role_permissions WHERE role_slug=?', [$slug]);
    DB::run('DELETE FROM roles WHERE slug=?', [$slug]);
    Security::clearPermissionCache();
    Security::audit((int)$admin['id'], 'rbac.role_delete', 'role', $slug, ['title' => $role['title']]);
    ok(['deleted' => $slug]);
}

if ($m !== 'GET') fail('متد نامعتبر', 405);

/* ── فهرست نقش‌ها و مدیران ── */
$admin = requireAdmin('roles.view');
$roles = [];
try {
    $roles = DB::rows("SELECT * FROM roles ORDER BY (slug='super_admin') DESC, is_system DESC, created_at ASC, slug ASC");
} catch (Throwable $e) {}

$known = array_column($roles, 'slug');
foreach (Security::rolePermissionsMap() as $slug => $_) {
    if (!in_array($slug, $known, true)) $roles[] = ['slug' => $slug, 'title' => $slug, 'description' => null, 'is_system' => 1];
}
$counts = array_column(DB::rows('SELECT admin_role, COUNT(*) c FROM users WHERE admin_role IS NOT NULL GROUP BY admin_role'), 'c', 'admin_role');
$validKeys = Security::allPermissionKeys();
foreach ($roles as &$r) {
    $p = Security::permissionsForRole($r['slug']);
    $r['permissions'] = $p === ['*'] ? ['*'] : array_values(array_intersect($p, $validKeys));
    $r['is_system']   = (int)$r['is_system'];
    $r['users_count'] = (int)($counts[$r['slug']] ?? 0);
    $r['editable']    = $r['slug'] !== 'super_admin';
}
unset($r);

$admins = DB::rows(
    "SELECT id, name, phone, admin_role, is_admin, status, last_login_at, created_at
     FROM users WHERE is_admin=1 OR (admin_role IS NOT NULL AND admin_role<>'') ORDER BY id ASC"
);
foreach ($admins as &$a) {
    $a['admin_role'] = Security::roleOf($a);
}
unset($a);

ok([
    'roles'          => $roles,
    'admins'         => Security::maskPhones($admin, $admins),
    'catalogue'      => Security::permissionCatalogue(),
    'default_matrix' => Security::rolePermissionsMap(),
    'can_manage'     => Security::hasPermission($admin, 'roles.manage'),
    'can_assign'     => Security::hasPermission($admin, 'admins.manage'),
]);
