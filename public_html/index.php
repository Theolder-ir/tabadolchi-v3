<?php
/**
 * تبادل‌چی v2 — Main Entry Point & API Router
 * - /          → Landing page (landing.html)
 * - /frontend/ → User Web Application (SPA)
 * - /admin/    → Standalone Comprehensive Admin Panel
 * - /api/*     → RESTful JSON API Router
 */

$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$uri = '/' . trim((string)$uri, '/');

if ($uri === '/api' || str_starts_with($uri, '/api/')) {
    @ini_set('display_errors', 0);
    error_reporting(0);

    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Content-Type: application/json; charset=UTF-8');

    // CORS: فقط دامنه خود سایت (قبلاً هر Origin دلخواهی بازتاب داده می‌شد)
    require_once __DIR__ . '/core/config.php';
    $origin  = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowed = array_filter(array_map('trim', explode(',', (string)(getenv('CORS_ORIGINS') ?: ''))));
    $siteOrigin = preg_replace('#^(https?://[^/]+).*$#', '$1', SITE_URL);
    $allowed[] = $siteOrigin;
    $allowed[] = preg_replace('#^(https?://)#', '$1www.', $siteOrigin);
    if ($origin !== '' && in_array(rtrim($origin, '/'), $allowed, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
    header('Cache-Control: no-store');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, Content-Type, Accept, X-Requested-With');

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    require_once __DIR__ . '/core/helpers.php';

    $cleanUri = '/' . trim(preg_replace('#^/api#', '', $uri), '/');
    $method   = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

    $routes = [
        // Public Settings
        'GET /settings/public' => 'settings/public.php',

        // Auth
        'POST /auth/send-otp'   => 'auth/send_otp.php',
        'POST /auth/verify-otp' => 'auth/verify_otp.php',
        'POST /auth/logout'     => 'auth/logout.php',

        // Users / Profile
        'GET /users/me'                          => 'users/me.php',
        'PATCH /users/me'                        => 'users/update.php',
        'POST /users/me/avatar'                  => 'users/avatar.php',
        'POST /users/me/vip'                     => 'users/vip.php',
        'GET /users/me/transactions'             => 'users/transactions.php',
        'GET /users/me/notifications'            => 'users/notifications.php',
        'POST /users/me/notifications/read-all'  => 'users/notif_read.php',
        'PATCH /users/me/tfa'                    => 'users/tfa.php',
        'GET /users/me/sessions'                 => 'users/sessions.php',
        'POST /users/me/sessions/revoke'         => 'users/sessions.php',
        'GET /users/me/referrals'                => 'users/referrals.php',

        // Ads
        'GET /ads'        => 'ads/list.php',
        'GET /ads/urgent' => 'ads/urgent.php',
        'GET /ads/pinned' => 'ads/pinned.php',
        'GET /ads/mine'   => 'ads/mine.php',
        'POST /ads'       => 'ads/create.php',

        // Wallet
        'POST /wallet/charge/request'  => 'wallet/charge_request.php',
        'GET /wallet/charge/verify'    => 'wallet/charge_verify.php',
        'POST /wallet/withdraw'        => 'wallet/withdraw.php',
        'GET /wallet/withdrawals/mine' => 'wallet/withdrawals_mine.php',

        // Tasks
        'GET /tasks/mine'           => 'tasks/mine.php',
        'GET /tasks/pending-review' => 'tasks/pending_review.php',

        // Tickets
        'GET /tickets/mine' => 'tickets/mine.php',
        'POST /tickets'     => 'tickets/create.php',

        // Social & Moderation
        'POST /social/bookmark' => 'social/bookmark.php',
        'POST /social/report'   => 'social/report.php',

        // Admin
        'GET /admin/dashboard'           => 'admin/dashboard.php',
        'GET /admin/ads'                 => 'admin/ads.php',
        'GET /admin/tasks'               => 'admin/tasks.php',
        'GET /admin/users'               => 'admin/users.php',
        'GET /admin/withdrawals'         => 'admin/withdrawals.php',
        'GET /admin/disputes'            => 'admin/disputes.php',
        'GET /admin/finance'             => 'admin/finance.php',
        'GET /admin/settings'            => 'admin/settings.php',
        'PATCH /admin/settings'          => 'admin/settings_save.php',
        'POST /admin/notifications/mass' => 'admin/notif_mass.php',
        'GET /admin/tickets'             => 'admin/tickets.php',
        'GET /admin/roles'               => 'admin/roles.php',
        'POST /admin/roles'              => 'admin/roles.php',
        'GET /admin/audit-logs'          => 'admin/audit_logs.php',
        'GET /admin/reports'             => 'admin/reports.php',
        'POST /admin/reports'            => 'admin/reports.php',
        // Admin v3 — RBAC, VIP, export, system
        'GET /admin/permissions'         => 'admin/permissions.php',
        'POST /admin/admins'             => 'admin/admins.php',
        'GET /admin/vip-plans'           => 'admin/vip_plans.php',
        'POST /admin/vip-plans'          => 'admin/vip_plans.php',
        'GET /admin/export'              => 'admin/export.php',
        'GET /admin/system/health'       => 'admin/system_health.php',
        'POST /admin/system/maintenance' => 'admin/maintenance.php',
    ];

    $dynamicRoutes = [
        '#^GET /ads/(\d+)$#'                         => ['ads/show.php',                ['id']],
        '#^POST /ads/(\d+)/start$#'                  => ['ads/start_task.php',          ['adId']],
        '#^POST /ads/(\d+)/status$#'                 => ['ads/status.php',              ['adId']],
        '#^POST /ads/(\d+)/bookmark$#'               => ['social/bookmark.php',         ['adId']],
        '#^POST /ads/(\d+)/tasks/(\d+)/submit$#'     => ['tasks/submit.php',            ['adId', 'taskId']],
        '#^POST /ads/(\d+)/tasks/(\d+)/review$#'     => ['tasks/review.php',            ['adId', 'taskId']],
        '#^POST /tasks/(\d+)/dispute$#'              => ['tasks/dispute.php',           ['taskId']],
        '#^POST /admin/ads/(\d+)/review$#'           => ['admin/ad_review.php',         ['adId']],
        '#^PATCH /admin/users/(\d+)$#'               => ['admin/user_patch.php',        ['userId']],
        '#^POST /admin/withdrawals/(\d+)/resolve$#'  => ['admin/withdraw_resolve.php',  ['wId']],
        '#^POST /admin/disputes/(\d+)/resolve$#'     => ['admin/dispute_resolve.php',   ['dId']],
        '#^GET /tickets/(\d+)/messages$#'            => ['tickets/messages.php',        ['ticketId']],
        '#^POST /tickets/(\d+)/reply$#'              => ['tickets/reply.php',           ['ticketId']],
        '#^POST /admin/tickets/(\d+)/action$#'       => ['admin/ticket_action.php',     ['ticketId']],
        '#^GET /admin/tickets/(\d+)$#'              => ['admin/ticket_detail.php',     ['ticketId']],
        '#^POST /admin/tickets/(\d+)/assign$#'       => ['admin/ticket_assign.php',     ['ticketId']],
        '#^GET /admin/users/(\d+)$#'                 => ['admin/user_detail.php',       ['userId']],
        '#^POST /admin/users/(\d+)/sessions/revoke$#' => ['admin/user_sessions.php',    ['userId']],
        '#^DELETE /admin/admins/(\d+)$#'             => ['admin/admins.php',            ['userId']],
        '#^(?:PATCH|PUT|DELETE) /admin/roles/([a-z0-9_]{2,40})$#' => ['admin/roles.php', ['slug']],
        '#^(?:PATCH|PUT|DELETE) /admin/vip-plans/([a-z0-9_-]{2,30})$#' => ['admin/vip_plans.php', ['code']],
        '#^(?:PATCH|DELETE) /admin/ads/(\d+)$#'      => ['admin/ad_manage.php',         ['adId']],
        '#^POST /admin/ads/(\d+)/pin$#'              => ['admin/ad_pin.php',            ['adId']],
    ];

    $key = "$method $cleanUri";

    if (isset($routes[$key])) {
        $file = __DIR__ . '/api/' . $routes[$key];
        if (file_exists($file)) {
            require $file;
            exit;
        }
    }

    foreach ($dynamicRoutes as $pattern => [$file, $paramNames]) {
        if (preg_match($pattern, $key, $matches)) {
            array_shift($matches);
            foreach ($paramNames as $i => $name) {
                $_GET[$name] = $matches[$i] ?? null;
            }
            $fullPath = __DIR__ . '/api/' . $file;
            if (file_exists($fullPath)) {
                require $fullPath;
                exit;
            }
        }
    }

    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'مسیر API یافت نشد: ' . $cleanUri], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($uri === '/' || $uri === '' || $uri === '/landing') {
    $landing = __DIR__ . '/landing.html';
    if (file_exists($landing)) {
        header('Content-Type: text/html; charset=UTF-8');
        readfile($landing);
    } else {
        header('Location: /frontend/');
    }
    exit;
}

if ($uri === '/app' || $uri === '/frontend') {
    header('Location: /frontend/');
    exit;
}

if ($uri === '/admin') {
    header('Location: /admin/');
    exit;
}

http_response_code(404);
echo '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><title>404</title></head><body style="font-family:Tahoma;text-align:center;padding:60px"><h1>۴۰۴ — صفحه موردنظر یافت نشد</h1><p><a href="/frontend/">بازگشت به برنامه</a></p></body></html>';
