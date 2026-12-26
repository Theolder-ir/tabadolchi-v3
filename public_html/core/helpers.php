<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/jwt.php';
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/security.php';
require_once __DIR__ . '/ledger.php';

/* ── JSON responses ──────────────────────────────────────── */
function ok(array $data = [], int $code = 200): void {
    http_response_code($code);
    echo json_encode(array_merge(['ok' => true, 'request_id' => Security::requestId()], $data), JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $msg, int $code = 400, array $extra = []): void {
    http_response_code($code);
    echo json_encode(array_merge([
        'ok'         => false,
        'error'      => $msg,
        'request_id' => Security::requestId(),
    ], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * خطای امن: پیام‌های منطقی (RuntimeException / InvalidArgumentException) به کاربر نمایش داده می‌شود،
 * اما خطاهای فنی (PDO و ...) فقط لاگ می‌شوند تا ساختار دیتابیس و مسیرها افشا نشود.
 */
function failSafe(string $prefix, Throwable $e, int $domainCode = 400): void {
    // تراکنش تکراری (کلید idempotency) = درخواست دوباره‌ی کاربر، نه خطای سرور
    if ($e instanceof PDOException && str_contains($e->getMessage(), 'idempotency')) {
        fail('این درخواست لحظاتی پیش ثبت شده است. از ارسال مجدد خودداری کنید.', 409);
    }
    if ($e instanceof RuntimeException || $e instanceof InvalidArgumentException) {
        if (!($e instanceof PDOException)) {
            fail($e->getMessage(), $domainCode);
        }
    }
    error_log($prefix . ' | ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    fail($prefix . '. لطفاً دوباره تلاش کنید یا با پشتیبانی تماس بگیرید (کد پیگیری: ' . Security::requestId() . ')', 500);
}

/* ── Input ───────────────────────────────────────────────── */
function body(): array {
    if (isset($GLOBALS['TEST_BODY'])) return $GLOBALS['TEST_BODY'];
    static $cache = null;
    if ($cache === null) {
        $raw   = file_get_contents('php://input');
        $cache = json_decode((string)$raw, true) ?? [];
    }
    return is_array($cache) ? $cache : [];
}

function input(string $key, $default = null) {
    return body()[$key] ?? $_REQUEST[$key] ?? $default;
}

function method(): string {
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
}

function bearerToken(): string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+(.+)$/i', $header, $m)) {
        return trim($m[1]);
    }
    return '';
}

/* ── Auth & RBAC Guards ──────────────────────────────────── */
function requireAuth(): array {
    $token = bearerToken();
    if ($token === '') fail('توکن احراز هویت ارسال نشده است', 401);

    try {
        $payload = JWT::verify($token);
    } catch (Throwable $e) {
        fail('خطا در پیکربندی امنیتی سرور', 500);
    }
    if (!$payload || empty($payload['userId'])) {
        fail('نشست کاربری نامعتبر یا منقضی شده است. لطفاً مجدداً وارد شوید.', 401);
    }

    // بررسی ابطال نشست در جدول user_sessions (در صورت وجود)
    $tokenHash = JWT::hashToken($token);
    try {
        $sess = DB::row('SELECT id, revoked_at, expires_at FROM user_sessions WHERE token_hash=? LIMIT 1', [$tokenHash]);
        if ($sess) {
            if (!empty($sess['revoked_at']) || strtotime($sess['expires_at']) < time()) {
                fail('این نشست کاربری خاتمه یافته است. لطفاً دوباره وارد شوید.', 401);
            }
            DB::run('UPDATE user_sessions SET last_active_at=? WHERE id=?', [date('Y-m-d H:i:s'), $sess['id']]);
        }
    } catch (Throwable $e) {
        // جدول نشست‌ها در نسخه‌های قدیمی‌تر
    }

    $user = DB::row('SELECT * FROM users WHERE id=? LIMIT 1', [(int)$payload['userId']]);
    if (!$user) fail('کاربر یافت نشد', 401);
    if ($user['status'] === 'blocked') fail('حساب کاربری شما مسدود شده است. با پشتیبانی تماس بگیرید.', 403);

    // حالت تعمیر و نگهداری: فقط مدیران به API دسترسی دارند
    $isStaff = !empty($user['is_admin']) || !empty($user['admin_role']);
    if (!$isStaff && in_array(strtolower((string)getSetting('maintenance_mode', '0')), ['1', 'true', 'on'], true)) {
        fail((string)(getSetting('maintenance_message', '') ?: 'سامانه در حال به‌روزرسانی است. لطفاً دقایقی دیگر مراجعه کنید.'), 503, ['maintenance' => true]);
    }

    // بررسی انقضای خودکار VIP
    if (!empty($user['is_vip']) && !empty($user['vip_until']) && strtotime($user['vip_until']) < time()) {
        DB::run('UPDATE users SET is_vip=0 WHERE id=?', [$user['id']]);
        $user['is_vip'] = 0;
        notify((int)$user['id'], 'info', 'پایان اشتراک VIP', 'مدت زمان اشتراک ویژه شما به پایان رسید. جهت بهره‌مندی مجدد، اشتراک خود را تمدید نمایید.');
    }

    return $user;
}

function requireAdmin(?string $permission = null): array {
    $user = requireAuth();
    $isAdmin = !empty($user['is_admin']) || !empty($user['admin_role']);
    if (!$isAdmin) {
        Security::audit((int)$user['id'], 'admin.unauthorized_access', 'user', $user['id']);
        fail('دسترسی به بخش مدیریت مجاز نیست', 403);
    }
    if ($permission !== null && !Security::hasPermission($user, $permission)) {
        Security::audit((int)$user['id'], 'admin.permission_denied', 'permission', $permission);
        fail('شما مجوز لازم («' . $permission . '») برای انجام این عملیات را ندارید', 403);
    }
    return $user;
}

/* ── Platform Settings Helper ────────────────────────────── */
function getSetting(string $key, $default = null) {
    static $settingsCache = null;
    if ($settingsCache === null) {
        try {
            $rows = DB::rows('SELECT `key`, `value` FROM settings');
            $settingsCache = array_column($rows, 'value', 'key');
        } catch (Throwable $e) {
            $settingsCache = [];
        }
    }
    return $settingsCache[$key] ?? $default;
}

/* ── SMS — ایران پیامک / FarazSMS (pattern API) ──────────── */
function sendSms(string $phone, string $code): bool {
    if (DEV_MODE) return true;
    if (!defined('IRANPAYAMAK_API_KEY') || IRANPAYAMAK_API_KEY === '') {
        error_log('SMS provider API key is not configured.');
        return false;
    }

    $payload = json_encode([
        'code'          => IRANPAYAMAK_PATTERN_CODE,
        'recipient'     => $phone,
        'line_number'   => IRANPAYAMAK_LINE_NUMBER,
        'number_format' => 'english',
        'attributes'    => ['code' => $code],
    ]);

    $ch = curl_init('https://api.iranpayamak.com/ws/v1/sms/pattern');
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $payload,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'Accept: application/json',
            'Api-Key: ' . IRANPAYAMAK_API_KEY,
        ],
    ]);
    $res  = curl_exec($ch);
    $err  = curl_error($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($res === false || $err) {
        error_log('iranpayamak send failed: http=' . $http . ' err=' . $err);
        return false;
    }
    if ($http === 201) return true;

    $json = json_decode((string)$res, true);
    if (is_array($json) && ($json['status'] ?? '') === 'success') return true;

    error_log('iranpayamak unexpected response: http=' . $http);
    return false;
}

/* ── Secure Upload Helper ────────────────────────────────── */
function saveUploadedImage(string $field, string $prefix, int $maxSizePx = 512): ?string {
    if (!isset($_FILES[$field]) || $_FILES[$field]['error'] !== UPLOAD_ERR_OK) return null;
    $file = $_FILES[$field];
    if ($file['size'] <= 0 || $file['size'] > MAX_UPLOAD * 1024 * 1024) {
        fail('حجم فایل بیش از حد مجاز (' . MAX_UPLOAD . ' مگابایت) است');
    }

    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    $finfo   = new finfo(FILEINFO_MIME_TYPE);
    $mime    = $finfo->file($file['tmp_name']);
    if (!isset($allowed[$mime])) {
        fail('فرمت فایل نامعتبر است. فقط تصاویر JPG، PNG، WebP و GIF مجاز هستند.');
    }

    $imgInfo = @getimagesize($file['tmp_name']);
    if (!$imgInfo || $imgInfo[0] < 10 || $imgInfo[1] < 10 || $imgInfo[0] > 6000 || $imgInfo[1] > 6000) {
        fail('ابعاد تصویر معتبر نیست');
    }

    if (!is_dir(UPLOAD_DIR)) {
        mkdir(UPLOAD_DIR, 0755, true);
    }

    $safePrefix = preg_replace('/[^a-zA-Z0-9_-]/', '', $prefix);
    $ext  = $allowed[$mime];
    $name = $safePrefix . '_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
    $dest = UPLOAD_DIR . $name;

    if (extension_loaded('gd') && in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        $src = match ($mime) {
            'image/jpeg' => @imagecreatefromjpeg($file['tmp_name']),
            'image/png'  => @imagecreatefrompng($file['tmp_name']),
            'image/webp' => @imagecreatefromwebp($file['tmp_name']),
        };
        if ($src) {
            [$w, $h] = [$imgInfo[0], $imgInfo[1]];
            $scale   = min(1.0, $maxSizePx / max($w, $h));
            $nw      = max(1, (int)round($w * $scale));
            $nh      = max(1, (int)round($h * $scale));
            $dst     = imagecreatetruecolor($nw, $nh);
            imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
            $name = preg_replace('/\.\w+$/', '.jpg', $name);
            $dest = UPLOAD_DIR . $name;
            imagejpeg($dst, $dest, 85);
            imagedestroy($src);
            imagedestroy($dst);
            return UPLOAD_URL . $name;
        }
    }

    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        fail('ذخیره فایل با خطا مواجه شد', 500);
    }
    return UPLOAD_URL . $name;
}

/* ── Safe Pagination Helper ──────────────────────────────── */
function paginate(string $countSql, string $dataSql, array $params, int $page, int $limit = 20): array {
    $page   = max(1, $page);
    $limit  = max(1, min(100, $limit));
    $total  = (int)DB::val($countSql, $params);
    $offset = ($page - 1) * $limit;
    $data   = DB::rows($dataSql . " LIMIT $limit OFFSET $offset", $params);
    return [
        'data'  => $data,
        'total' => $total,
        'page'  => $page,
        'limit' => $limit,
        'pages' => max(1, (int)ceil($total / $limit)),
    ];
}

/* ── Notification Helper ─────────────────────────────────── */
function notify(int $userId, string $icon, string $title, string $body = '', string $category = 'operational', ?string $linkScreen = null): void {
    $allowedIcons = ['ok', 'warn', 'info', 'ad', 'money'];
    if (!in_array($icon, $allowedIcons, true)) $icon = 'info';
    try {
        DB::run(
            'INSERT INTO notifications (user_id, icon, category, title, body, link_screen, created_at) VALUES (?,?,?,?,?,?,?)',
            [$userId, $icon, $category, mb_substr($title, 0, 150), mb_substr($body, 0, 400), $linkScreen, date('Y-m-d H:i:s')]
        );
    } catch (Throwable $e) {
        // Fallback for v1 schema before migration
        DB::run(
            'INSERT INTO notifications (user_id, icon, title, body, link_screen) VALUES (?,?,?,?,?)',
            [$userId, $icon, mb_substr($title, 0, 150), mb_substr($body, 0, 400), $linkScreen]
        );
    }
}

/* ── Safe External URL ───────────────────────────────────── */
function safeUrl(?string $url): string {
    $url = trim((string)$url);
    if (preg_match('#^https?://[^\s<>"\']+$#i', $url)) return $url;
    return '';
}

/* ── Achievements, Levels & Referral Qualification ───────── */
function awardAchievement(int $userId, string $code): void {
    $exists = DB::val('SELECT id FROM user_achievements WHERE user_id=? AND ach_code=?', [$userId, $code]);
    if ($exists) return;
    DB::run('INSERT INTO user_achievements (user_id, ach_code) VALUES (?,?)', [$userId, $code]);
    $ach = DB::row('SELECT title, emoji FROM achievements WHERE code=?', [$code]);
    if ($ach) {
        notify($userId, 'ok', 'دستاورد جدید ' . $ach['emoji'], 'شما نشان «' . $ach['title'] . '» را کسب کردید');
    }
}

function checkAchievements(int $userId): void {
    $tasksDone   = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE doer_id=? AND status='done'", [$userId]);
    $totalEarned = (int)DB::val("SELECT COALESCE(SUM(reward_paid),0) FROM tasks WHERE doer_id=? AND status='done'", [$userId]);
    $rep         = (int)DB::val('SELECT reputation FROM users WHERE id=?', [$userId]);
    $swapsDone   = (int)DB::val("SELECT COUNT(*) FROM tasks t JOIN ads a ON a.id=t.ad_id WHERE t.doer_id=? AND t.status='done' AND a.reward_type!='cash'", [$userId]);

    if ($tasksDone >= 1)       awardAchievement($userId, 'first_task');
    if ($tasksDone >= 10)      awardAchievement($userId, 'ten_tasks');
    if ($tasksDone >= 100)     awardAchievement($userId, 'hundred_tasks');
    if ($totalEarned >= 1000000) awardAchievement($userId, 'million_earn');
    if ($rep >= 95)            awardAchievement($userId, 'five_star');
    if ($swapsDone >= 5)       awardAchievement($userId, 'five_swaps');

    $level = $tasksDone >= 150 ? 'Diamond' : ($tasksDone >= 50 ? 'Gold' : ($tasksDone >= 10 ? 'Silver' : 'Bronze'));
    $cur   = DB::val('SELECT level FROM users WHERE id=?', [$userId]);
    if ($cur && $cur !== $level) {
        DB::run('UPDATE users SET level=? WHERE id=?', [$level, $userId]);
        if (in_array($level, ['Gold', 'Diamond'], true)) {
            awardAchievement($userId, 'golden_user');
        }
        notify($userId, 'ok', 'ارتقای سطح کاربری 🎉', 'تبریک! سطح کاربری شما به ' . $level . ' ارتقا یافت.');
    }

    // بررسی پاداش دعوت دوستان پس از تکمیل اولین تسک واقعی توسط کاربر دعوت‌شده
    if ($tasksDone >= 1) {
        qualifyReferralReward($userId);
    }
}

function qualifyReferralReward(int $invitedUserId): void {
    try {
        $ref = DB::rowForUpdate(
            "SELECT * FROM referrals WHERE invited_id=? AND status='pending' LIMIT 1",
            [$invitedUserId]
        );
        if (!$ref) return;

        $rewardAmount = (int)getSetting('referral_reward', 5000);
        $inviterId    = (int)$ref['inviter_id'];

        DB::run(
            "UPDATE referrals SET status='rewarded', reward_amount=?, qualified_at=? WHERE id=?",
            [$rewardAmount, date('Y-m-d H:i:s'), $ref['id']]
        );

        if ($rewardAmount > 0) {
            $w = Ledger::lockUserWallet($inviterId);
            $newBal = $w['balance'] + $rewardAmount;
            DB::run('UPDATE users SET balance=? WHERE id=?', [$newBal, $inviterId]);
            Ledger::recordTransaction([
                'user_id'         => $inviterId,
                'type'            => 'reward',
                'amount'          => $rewardAmount,
                'balance_before'  => $w['balance'],
                'balance_after'   => $newBal,
                'locked_before'   => $w['locked'],
                'locked_after'    => $w['locked'],
                'reference_type'  => 'referral',
                'reference_id'    => (int)$ref['id'],
                'idempotency_key' => 'referral_reward_' . $ref['id'],
                'description'     => 'پاداش دعوت کاربر فعال (تکمیل اولین تسک)',
                'status'          => 'done',
                'actor_id'        => $invitedUserId,
            ]);
            notify($inviterId, 'money', 'پاداش دعوت دوستان واریز شد 🎁', number_format($rewardAmount) . ' تومان بابت فعالیت کاربر دعوت‌شده به کیف‌پول شما افزوده شد.');
        }
    } catch (Throwable $e) {
        error_log('qualifyReferralReward error: ' . $e->getMessage());
    }
}

/* ── Settle Ad Budget on Completion ──────────────────────── */
function settleAd(int $adId): void {
    $ad = DB::rowForUpdate('SELECT * FROM ads WHERE id=? LIMIT 1', [$adId]);
    if (!$ad || $ad['status'] !== 'approved' || (int)$ad['done'] < (int)$ad['need']) return;

    DB::run("UPDATE ads SET status='completed' WHERE id=?", [$adId]);

    $leftover = (int)$ad['budget_locked'];
    if ($leftover > 0) {
        $ownerW = Ledger::lockUserWallet((int)$ad['owner_id']);
        $newBal = $ownerW['balance'] + $leftover;
        $newLck = max(0, $ownerW['locked'] - $leftover);
        DB::run('UPDATE users SET balance=?, locked=? WHERE id=?', [$newBal, $newLck, $ad['owner_id']]);
        DB::run('UPDATE ads SET budget_locked=0 WHERE id=?', [$adId]);
        Ledger::recordTransaction([
            'user_id'         => (int)$ad['owner_id'],
            'type'            => 'unlock',
            'amount'          => $leftover,
            'balance_before'  => $ownerW['balance'],
            'balance_after'   => $newBal,
            'locked_before'   => $ownerW['locked'],
            'locked_after'    => $newLck,
            'reference_type'  => 'ad',
            'reference_id'    => $adId,
            'idempotency_key' => 'ad_complete_unlock_' . $adId,
            'description'     => 'آزادسازی بودجه باقیمانده آگهی تکمیل‌شده #' . $adId,
            'status'          => 'done',
        ]);
    }
    notify((int)$ad['owner_id'], 'ok', 'آگهی تکمیل شد 🎉', 'آگهی «' . $ad['title'] . '» به ظرفیت کامل رسید.');
}

/* ── ZarinPal Payment Gateway ────────────────────────────── */
function zarinpalRequest(int $amountToman, string $desc, string $callback): array {
    $merchant = (string)getSetting('zarinpal_merchant', ZARINPAL_MERCHANT);
    $url = ZARINPAL_SANDBOX
        ? 'https://sandbox.zarinpal.com/pg/v4/payment/request.json'
        : 'https://api.zarinpal.com/pg/v4/payment/request.json';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode([
            'merchant_id'  => $merchant,
            'amount'       => $amountToman * 10, // ریال
            'description'  => $desc,
            'callback_url' => $callback,
        ]),
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
    ]);
    $res = json_decode((string)curl_exec($ch), true);
    curl_close($ch);
    return $res['data'] ?? [];
}

function zarinpalVerify(string $authority, int $amountToman): array {
    $merchant = (string)getSetting('zarinpal_merchant', ZARINPAL_MERCHANT);
    $url = ZARINPAL_SANDBOX
        ? 'https://sandbox.zarinpal.com/pg/v4/payment/verify.json'
        : 'https://api.zarinpal.com/pg/v4/payment/verify.json';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode([
            'merchant_id' => $merchant,
            'amount'      => $amountToman * 10, // ریال
            'authority'   => $authority,
        ]),
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 15,
    ]);
    $res = json_decode((string)curl_exec($ch), true);
    curl_close($ch);
    return $res['data'] ?? [];
}
