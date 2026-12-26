<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد درخواست نامعتبر است', 405);

$phone  = preg_replace('/\D/', '', (string)(input('phone') ?? ''));
$code   = trim((string)(input('code') ?? ''));
$refBy  = strtoupper(trim((string)(input('invite_code') ?? '')));
$tfaPin = trim((string)(input('tfa_pin') ?? ''));

if (!preg_match('/^09\d{9}$/', $phone) || !preg_match('/^\d{6}$/', $code)) {
    fail('شماره موبایل یا کد تایید ۶ رقمی معتبر نیست');
}

try {
    // محافظت در برابر Brute-force: حداکثر ۶ تلاش ناموفق در ۱۰ دقیقه
    $since = date('Y-m-d H:i:s', time() - 600);
    $recentAttempts = (int)DB::val(
        'SELECT COUNT(*) FROM otp_attempts WHERE phone=? AND created_at > ?',
        [$phone, $since]
    );
    if ($recentAttempts >= 6) {
        Security::audit(null, 'auth.otp_lockout', 'phone', $phone);
        fail('تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ۱۰ دقیقه صبر کنید.', 429);
    }

    $now = date('Y-m-d H:i:s');
    $otp = DB::row(
        'SELECT * FROM otps WHERE phone=? AND code=? AND used=0 AND expires_at > ? ORDER BY id DESC LIMIT 1',
        [$phone, $code, $now]
    );

    if (!$otp) {
        DB::run('INSERT INTO otp_attempts (phone, ip_address, created_at) VALUES (?,?,?)', [$phone, Security::clientIp(), $now]);
        fail('کد تایید واردشده اشتباه یا منقضی شده است');
    }

    $user = DB::row('SELECT * FROM users WHERE phone=? LIMIT 1', [$phone]);
    if ($user && $user['status'] === 'blocked') {
        Security::audit((int)$user['id'], 'auth.blocked_verify_attempt', 'user', $user['id']);
        fail('حساب کاربری شما مسدود است.', 403);
    }

    // بررسی رمز دومرحله‌ای واقعی در صورت فعال بودن برای کاربر
    if ($user && !empty($user['tfa_enabled']) && !empty($user['tfa_pin_hash'])) {
        if ($tfaPin === '') {
            ok(['requires_tfa' => true, 'message' => 'رمز امنیتی دومرحله‌ای خود را وارد کنید']);
        }
        if (!password_verify($tfaPin, $user['tfa_pin_hash'])) {
            DB::run('INSERT INTO otp_attempts (phone, ip_address, created_at) VALUES (?,?,?)', [$phone, Security::clientIp(), $now]);
            fail('رمز امنیتی دومرحله‌ای اشتباه است', 401);
        }
    }

    DB::begin();
    DB::run('UPDATE otps SET used=1 WHERE id=?', [$otp['id']]);
    DB::run('DELETE FROM otp_attempts WHERE phone=?', [$phone]);

    $isNewUser = false;
    if (!$user) {
        $isNewUser = true;
        $refCode = 'TBD-' . strtoupper(bin2hex(random_bytes(3)));
        $refId   = null;
        if ($refBy !== '') {
            $inviter = DB::row('SELECT id, phone FROM users WHERE referral_code=? AND status=\'active\' LIMIT 1', [$refBy]);
            if ($inviter && $inviter['phone'] !== $phone) {
                $refId = (int)$inviter['id'];
            }
        }
        DB::run(
            'INSERT INTO users (phone, referral_code, referred_by, status, reputation, last_login_at, created_at)
             VALUES (?,?,?,?,75,?,?)',
            [$phone, $refCode, $refId, 'active', $now, $now]
        );
        $newUserId = (int)DB::lastId();
        $user = DB::row('SELECT * FROM users WHERE id=? LIMIT 1', [$newUserId]);

        if ($refId) {
            DB::run(
                'INSERT INTO referrals (inviter_id, invited_id, status, created_at) VALUES (?,?,?,?)',
                [$refId, $newUserId, 'pending', $now]
            );
            notify(
                $refId,
                'ok',
                'دعوت موفق عضو جدید 🎉',
                'یک کاربر با کد دعوت شما ثبت‌نام کرد. پس از انجام اولین تسک توسط ایشان، پاداش معرفی به کیف‌پول شما واریز می‌شود.'
            );
        }
        notify($newUserId, 'ok', 'به تبادل‌چی خوش آمدید 👋', 'حساب کاربری شما با موفقیت ایجاد شد. از بخش بازار می‌توانید اولین درآمد خود را کسب کنید.');
    } else {
        DB::run('UPDATE users SET last_login_at=? WHERE id=?', [$now, $user['id']]);
    }

    $jti   = bin2hex(random_bytes(16));
    $token = JWT::sign([
        'userId' => (int)$user['id'],
        'role'   => $user['admin_role'] ?? ($user['is_admin'] ? 'super_admin' : 'user'),
        'jti'    => $jti,
    ]);

    // ثبت نشست فعال در جدول user_sessions
    try {
        DB::run(
            'INSERT INTO user_sessions (user_id, token_hash, device_label, ip_address, user_agent, expires_at, last_active_at, created_at)
             VALUES (?,?,?,?,?,?,?,?)',
            [
                (int)$user['id'],
                JWT::hashToken($token),
                mb_substr(Security::userAgent(), 0, 100),
                Security::clientIp(),
                Security::userAgent(),
                date('Y-m-d H:i:s', time() + JWT_TTL),
                $now,
                $now,
            ]
        );
    } catch (Throwable $e) {
        // جدول نشست‌ها در صورت عدم مهاجرت
    }

    Security::audit((int)$user['id'], $isNewUser ? 'auth.register' : 'auth.login', 'user', $user['id']);
    DB::commit();

    ok([
        'token'       => $token,
        'is_new_user' => $isNewUser,
        'user'        => [
            'id'          => (int)$user['id'],
            'name'        => $user['name'],
            'phone'       => $user['phone'],
            'is_admin'    => (bool)$user['is_admin'] || !empty($user['admin_role']),
            'admin_role'  => $user['admin_role'] ?? ($user['is_admin'] ? 'super_admin' : null),
            'permissions' => Security::getUserPermissions($user),
            'level'       => $user['level'],
            'avatar_url'  => $user['avatar_url'],
        ],
    ]);
} catch (Throwable $e) {
    DB::rollback();
    error_log('verify_otp error: ' . $e->getMessage());
    fail('خطا در پردازش ورود. لطفاً مجدداً تلاش کنید.', 500);
}
