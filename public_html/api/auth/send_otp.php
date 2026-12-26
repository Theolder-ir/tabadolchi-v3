<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد درخواست نامعتبر است', 405);

$phone = preg_replace('/\D/', '', (string)(input('phone') ?? ''));
if (!preg_match('/^09\d{9}$/', $phone)) {
    fail('شماره موبایل واردشده معتبر نیست (مثال: 09121234567)');
}

// بررسی مسدود بودن حساب پیش از ارسال پیامک
$existingUser = DB::row('SELECT id, status FROM users WHERE phone=? LIMIT 1', [$phone]);
if ($existingUser && $existingUser['status'] === 'blocked') {
    Security::audit((int)$existingUser['id'], 'auth.blocked_login_attempt', 'user', $existingUser['id']);
    fail('حساب کاربری مرتبط با این شماره مسدود شده است. لطفاً با پشتیبانی تماس بگیرید.', 403);
}

$otpTtl = (int)getSetting('otp_ttl_seconds', OTP_TTL);
if ($otpTtl < 60) $otpTtl = 120;

// ۱. محدودیت ارسال مجدد در بازه OTP_TTL ثانیه
$sinceRecent = date('Y-m-d H:i:s', time() - $otpTtl);
$recentOtp   = DB::row(
    'SELECT created_at FROM otps WHERE phone=? AND created_at > ? ORDER BY id DESC LIMIT 1',
    [$phone, $sinceRecent]
);
if ($recentOtp) {
    $wait = max(1, $otpTtl - (time() - strtotime($recentOtp['created_at'])));
    fail("لطفاً {$wait} ثانیه دیگر برای دریافت مجدد کد صبر کنید", 429, ['retry_after' => $wait]);
}

// ۲. محدودیت حداکثر ۵ درخواست در هر ساعت برای هر شماره و ۱۰ درخواست برای هر IP
if (!Security::rateLimit('send_otp_phone', $phone, 5, 3600)) {
    fail('تعداد درخواست‌های کد تایید برای این شماره بیش از حد مجاز در ساعت است. کمی بعد تلاش کنید.', 429);
}
if (!Security::rateLimit('send_otp_ip', Security::clientIp(), 12, 3600)) {
    fail('تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.', 429);
}

$code    = (string)random_int(100000, 999999);
$expires = date('Y-m-d H:i:s', time() + $otpTtl);

try {
    DB::run('UPDATE otps SET used=1 WHERE phone=? AND used=0', [$phone]);
    DB::run(
        'INSERT INTO otps (phone, code, ip_address, expires_at, created_at) VALUES (?,?,?,?,?)',
        [$phone, $code, Security::clientIp(), $expires, date('Y-m-d H:i:s')]
    );
} catch (Throwable $e) {
    error_log('send_otp db error: ' . $e->getMessage());
    fail('خطای سرویس پایگاه داده. لطفاً مجدداً تلاش کنید.', 500);
}

$sent = sendSms($phone, $code);
if (!$sent && !DEV_MODE) {
    error_log('send_otp sms delivery failed for ' . $phone);
    fail('خطا در برقراری ارتباط با درگاه پیامک. لطفاً چند لحظه دیگر تلاش کنید.', 502);
}

$resp = [
    'message' => 'کد تایید ۶ رقمی ارسال شد',
    'ttl'     => $otpTtl,
];

if (DEV_MODE) {
    $resp['dev_code'] = $code;
}

ok($resp);
