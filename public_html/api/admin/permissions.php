<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

// کاتالوگ مجوزها برای هر ادمین قابل مشاهده است (فقط متادیتا، بدون داده حساس)
$admin = requireAdmin();
ok([
    'catalogue'      => Security::permissionCatalogue(),
    'legacy_aliases' => Security::legacyPermissionAliases(),
    'role'           => Security::roleOf($admin),
    'role_title'     => (function () use ($admin) {
        try { return DB::val('SELECT title FROM roles WHERE slug=? LIMIT 1', [Security::roleOf($admin)]); } catch (Throwable $e) { return null; }
    })(),
    'is_super_admin' => Security::isSuperAdmin($admin),
    'my_permissions' => Security::getUserPermissions($admin),
]);
