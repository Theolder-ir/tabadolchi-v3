<?php
require_once __DIR__ . '/db.php';

/**
 * تبادل‌چی v2 — ماژول امنیت، کنترل دسترسی مبتنی بر نقش (RBAC)،
 * محدودیت نرخ درخواست (Rate Limit) و ثبت وقایع حسابرسی (Audit Log)
 */
class Security {
    private static ?string $reqId = null;

    public static function requestId(): string {
        if (self::$reqId === null) {
            self::$reqId = bin2hex(random_bytes(8));
        }
        return self::$reqId;
    }

    public static function clientIp(): string {
        // X-Forwarded-For فقط وقتی پذیرفته می‌شود که درخواست از یک پروکسی مورد اعتماد (TRUSTED_PROXIES در .env) آمده باشد
        $remote  = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
        $trusted = array_filter(array_map('trim', explode(',', (string)(getenv('TRUSTED_PROXIES') ?: ''))));
        $ip = $remote;
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP']) && in_array($remote, $trusted, true)) {
            $ip = $_SERVER['HTTP_CF_CONNECTING_IP'];
        } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR']) && in_array($remote, $trusted, true)) {
            $ip = $_SERVER['HTTP_X_FORWARDED_FOR'];
        }
        if (str_contains($ip, ',')) {
            $ip = trim(explode(',', $ip)[0]);
        }
        return substr(preg_replace('/[^0-9a-fA-F:.]/', '', $ip), 0, 45) ?: '0.0.0.0';
    }

    public static function userAgent(): string {
        return mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? 'unknown'), 0, 250);
    }

    /**
     * بررسی و ثبت محدودیت نرخ درخواست (Rate Limiter)
     */
    public static function rateLimit(string $action, string $subjectKey, int $maxAttempts, int $windowSeconds): bool {
        try {
            $since = date('Y-m-d H:i:s', time() - $windowSeconds);
            $count = (int)DB::val(
                'SELECT COUNT(*) FROM rate_limits WHERE action_key=? AND subject_key=? AND created_at > ?',
                [$action, $subjectKey, $since]
            );
            if ($count >= $maxAttempts) {
                return false;
            }
            DB::run(
                'INSERT INTO rate_limits (action_key, subject_key, ip_address, created_at) VALUES (?,?,?,?)',
                [$action, $subjectKey, self::clientIp(), date('Y-m-d H:i:s')]
            );
            return true;
        } catch (Throwable $e) {
            error_log('RateLimit error: ' . $e->getMessage());
            return true;
        }
    }

    /**
     * کاتالوگ کامل مجوزهای ریزدانه، گروه‌بندی‌شده بر اساس ماژول (با برچسب فارسی)
     */
    public static function permissionCatalogue(): array {
        return [
            ['module' => 'dashboard', 'title' => 'داشبورد', 'permissions' => [
                'dashboard.view' => 'مشاهده داشبورد و شاخص‌ها',
            ]],
            ['module' => 'users', 'title' => 'کاربران', 'permissions' => [
                'users.view'           => 'مشاهده فهرست و پروفایل کاربران',
                'users.view_phone'     => 'مشاهده کامل شماره موبایل (در غیر این صورت ماسک می‌شود)',
                'users.edit'           => 'ویرایش سطح، اعتبار و یادداشت داخلی کاربر',
                'users.block'          => 'مسدودسازی / محدودسازی کاربر',
                'users.sessions'       => 'مشاهده و ابطال نشست‌های کاربر',
                'users.balance_adjust' => 'اصلاح موجودی کیف‌پول (تراکنش اصلاحی)',
            ]],
            ['module' => 'admins', 'title' => 'مدیران و نقش‌ها', 'permissions' => [
                'admins.manage' => 'اعطا / لغو نقش مدیریتی به کاربران',
                'roles.view'    => 'مشاهده نقش‌ها و ماتریس دسترسی',
                'roles.manage'  => 'ایجاد، ویرایش و حذف نقش‌های سفارشی',
            ]],
            ['module' => 'ads', 'title' => 'آگهی‌ها', 'permissions' => [
                'ads.view'   => 'مشاهده آگهی‌ها',
                'ads.review' => 'تایید / رد / توقف آگهی',
                'ads.edit'   => 'ویرایش محتوای آگهی',
                'ads.pin'    => 'سنجاق و فوری‌سازی آگهی',
                'ads.delete' => 'حذف یا لغو آگهی',
            ]],
            ['module' => 'tasks', 'title' => 'تسک‌ها', 'permissions' => [
                'tasks.view'   => 'مشاهده تسک‌ها و مدارک',
                'tasks.manage' => 'مدیریت تسک‌ها',
            ]],
            ['module' => 'disputes', 'title' => 'داوری اختلاف', 'permissions' => [
                'disputes.view'    => 'مشاهده پرونده‌های اختلاف',
                'disputes.resolve' => 'صدور رای داوری',
            ]],
            ['module' => 'withdrawals', 'title' => 'برداشت‌ها', 'permissions' => [
                'withdrawals.view'    => 'مشاهده درخواست‌های برداشت',
                'withdrawals.resolve' => 'پرداخت / رد درخواست برداشت',
            ]],
            ['module' => 'finance', 'title' => 'مالی', 'permissions' => [
                'finance.view'   => 'مشاهده دفترکل و خلاصه مالی',
                'finance.export' => 'خروجی CSV (کاربران، تراکنش‌ها، برداشت‌ها)',
            ]],
            ['module' => 'tickets', 'title' => 'پشتیبانی', 'permissions' => [
                'tickets.view'   => 'مشاهده تیکت‌ها',
                'tickets.reply'  => 'پاسخ، بستن و بازگشایی تیکت',
                'tickets.assign' => 'ارجاع تیکت به مدیر',
            ]],
            ['module' => 'reports', 'title' => 'گزارش‌ها و تخلفات', 'permissions' => [
                'reports.view' => 'مشاهده گزارش‌های تحلیلی',
                'abuse.manage' => 'رسیدگی به گزارش‌های تخلف',
            ]],
            ['module' => 'notifications', 'title' => 'اعلان‌ها', 'permissions' => [
                'notifications.send' => 'ارسال اعلان همگانی و هدفمند',
            ]],
            ['module' => 'settings', 'title' => 'تنظیمات', 'permissions' => [
                'settings.view'    => 'مشاهده تنظیمات (کلیدها ماسک‌شده)',
                'settings.manage'  => 'تغییر تنظیمات و حالت تعمیر',
                'settings.secrets' => 'مشاهده و تغییر کلیدهای محرمانه درگاه',
                'vip.manage'       => 'مدیریت طرح‌های VIP',
            ]],
            ['module' => 'system', 'title' => 'سیستم و امنیت', 'permissions' => [
                'audit.view'    => 'مشاهده لاگ ممیزی',
                'system.health' => 'مشاهده سلامت سیستم',
            ]],
        ];
    }

    /** فهرست تخت کلیدهای معتبر مجوز */
    public static function allPermissionKeys(): array {
        $keys = [];
        foreach (self::permissionCatalogue() as $g) {
            foreach ($g['permissions'] as $k => $_) $keys[] = $k;
        }
        return $keys;
    }

    /** کلیدهای قدیمی (نسخه ۲) → کلیدهای ریزدانه نسخه ۳ */
    public static function legacyPermissionAliases(): array {
        return [
            'users.manage'   => ['users.edit', 'users.block', 'users.sessions'],
            'finance.manage' => ['users.balance_adjust'],
            'pricing.view'   => ['settings.view'],
            'pricing.manage' => ['settings.view', 'settings.manage', 'vip.manage'],
            'deposits.view'  => ['finance.view'],
        ];
    }

    /**
     * ماتریس پیش‌فرض نقش‌های سیستمی (کلیدهای ریزدانه).
     * منبع اصلی پس از مهاجرت ۰۰۲ جدول role_permissions است؛ این ماتریس پشتیبان است.
     */
    public static function rolePermissionsMap(): array {
        return [
            'super_admin' => ['*'],
            'operations'  => [
                'dashboard.view', 'users.view', 'users.edit', 'users.block', 'users.sessions',
                'ads.view', 'ads.review', 'ads.edit', 'ads.pin',
                'tasks.view', 'tasks.manage', 'disputes.view', 'disputes.resolve',
                'notifications.send', 'reports.view', 'abuse.manage', 'tickets.view', 'tickets.assign',
            ],
            'finance' => [
                'dashboard.view', 'finance.view', 'finance.export', 'users.view', 'users.balance_adjust',
                'withdrawals.view', 'withdrawals.resolve', 'disputes.view',
                'settings.view', 'settings.manage', 'vip.manage', 'reports.view',
            ],
            'ad_moderator' => [
                'dashboard.view', 'ads.view', 'ads.review', 'ads.edit', 'tasks.view', 'abuse.manage',
            ],
            'support' => [
                'dashboard.view', 'tickets.view', 'tickets.reply', 'users.view', 'tasks.view', 'disputes.view',
            ],
            'trust_safety' => [
                'dashboard.view', 'users.view', 'users.edit', 'users.block', 'users.sessions', 'users.view_phone',
                'disputes.view', 'disputes.resolve', 'abuse.manage', 'tasks.view', 'audit.view', 'reports.view',
            ],
            'analyst' => [
                'dashboard.view', 'reports.view', 'finance.view', 'ads.view', 'tasks.view', 'users.view',
            ],
        ];
    }

    /** نقش مؤثر کاربر ('' یعنی غیرمدیر) */
    public static function roleOf(array $user): string {
        $role = (string)($user['admin_role'] ?? '');
        if ($role !== '') return $role;
        return !empty($user['is_admin']) ? 'super_admin' : '';
    }

    public static function isSuperAdmin(array $user): bool {
        return self::roleOf($user) === 'super_admin';
    }

    /** گسترش کلیدهای قدیمی به کلیدهای جدید (کلید قدیمی هم حفظ می‌شود) */
    public static function expandPermissions(array $perms): array {
        $aliases = self::legacyPermissionAliases();
        $out = [];
        foreach ($perms as $p) {
            $p = (string)$p;
            $out[] = $p;
            if (isset($aliases[$p])) {
                foreach ($aliases[$p] as $np) $out[] = $np;
            }
        }
        return array_values(array_unique($out));
    }

    /** مجوزهای یک نقش (از DB در صورت وجود، وگرنه ماتریس پیش‌فرض) */
    private static array $roleCache = [];

    public static function clearPermissionCache(): void {
        self::$roleCache = [];
    }

    public static function permissionsForRole(string $role): array {
        if ($role === '') return [];
        if ($role === 'super_admin') return ['*'];
        if (isset(self::$roleCache[$role])) return self::$roleCache[$role];
        $map  = self::rolePermissionsMap();
        $perms = null;
        try {
            $roleRow = DB::row('SELECT slug, is_system FROM roles WHERE slug=? LIMIT 1', [$role]);
            $dbPerms = array_column(DB::rows('SELECT permission_key FROM role_permissions WHERE role_slug=?', [$role]), 'permission_key');
            if ($dbPerms) {
                $perms = $dbPerms;
            } elseif ($roleRow && empty($roleRow['is_system'])) {
                $perms = []; // نقش سفارشی بدون مجوز
            }
        } catch (Throwable $e) {
            // جدول هنوز مهاجرت نشده است
        }
        if ($perms === null) $perms = $map[$role] ?? [];
        return self::$roleCache[$role] = self::expandPermissions($perms);
    }

    /**
     * دریافت تمام مجوزهای کاربر ادمین
     */
    public static function getUserPermissions(array $user): array {
        if (empty($user['is_admin']) && empty($user['admin_role'])) {
            return [];
        }
        return self::permissionsForRole(self::roleOf($user));
    }

    public static function hasPermission(array $user, string $permission): bool {
        $perms = self::getUserPermissions($user);
        return self::permsAllow($perms, $permission);
    }

    public static function permsAllow(array $perms, string $permission): bool {
        if (in_array('*', $perms, true)) return true;
        if (in_array($permission, $perms, true)) return true;
        // پشتیبانی از wildcard ماژول مثل ads.*
        $parts = explode('.', $permission);
        if (count($parts) === 2 && in_array($parts[0] . '.*', $perms, true)) {
            return true;
        }
        // کلید قدیمی: اگر اولین معادل جدیدش موجود باشد، مجاز است
        $aliases = self::legacyPermissionAliases();
        if (isset($aliases[$permission])) {
            return in_array($aliases[$permission][0], $perms, true);
        }
        return false;
    }

    /** ماسک شماره موبایل: 0912***4567 */
    public static function maskPhone(?string $phone): ?string {
        if ($phone === null || $phone === '') return $phone;
        $len = strlen($phone);
        if ($len <= 6) return str_repeat('*', $len);
        return substr($phone, 0, 4) . str_repeat('*', max(3, $len - 8)) . substr($phone, -4);
    }

    /** ماسک فیلدهای شماره در ردیف‌ها مگر آنکه ادمین مجوز users.view_phone داشته باشد */
    public static function maskPhones(array $admin, array $rows, array $fields = ['phone']): array {
        if (self::hasPermission($admin, 'users.view_phone')) return $rows;
        foreach ($rows as &$r) {
            if (!is_array($r)) continue;
            foreach ($fields as $f) {
                if (array_key_exists($f, $r)) $r[$f] = self::maskPhone($r[$f]);
            }
        }
        unset($r);
        return $rows;
    }

    /**
     * ثبت رویداد در Audit Log (بدون ذخیره رمزها، OTP یا توکن‌ها)
     */
    public static function audit(
        ?int $actorId,
        string $action,
        string $targetType,
        $targetId = null,
        array $details = [],
        string $reason = ''
    ): void {
        // حذف کلیدهای حساس احتمالی
        $redactedKeys = ['password', 'code', 'otp', 'token', 'secret', 'api_key', 'pin', 'tfa_pin'];
        foreach ($redactedKeys as $rk) {
            unset($details[$rk]);
        }
        try {
            DB::run(
                'INSERT INTO audit_logs (actor_id, action, target_type, target_id, details_json, reason, ip_address, user_agent, request_id, created_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?)',
                [
                    $actorId,
                    $action,
                    $targetType,
                    $targetId !== null ? (string)$targetId : null,
                    $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
                    mb_substr($reason, 0, 300),
                    self::clientIp(),
                    self::userAgent(),
                    self::requestId(),
                    date('Y-m-d H:i:s'),
                ]
            );
        } catch (Throwable $e) {
            error_log('AuditLog write failed: ' . $e->getMessage());
        }
    }

    /**
     * اعتبارسنجی شماره شبا ایرانی (IR + 24 رقم)
     */
    public static function isValidSheba(string $sheba): bool {
        $sheba = strtoupper(preg_replace('/\s+/', '', $sheba));
        return (bool)preg_match('/^IR\d{24}$/', $sheba);
    }
}
