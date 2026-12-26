<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();

$amount    = (int)input('amount', 0);
$sheba     = strtoupper(preg_replace('/\s+/', '', (string)input('sheba', $user['sheba'] ?? '')));
$bankName  = mb_substr(trim((string)input('bank_name', $user['bank_name'] ?? '')), 0, 60);
$ownerName = mb_substr(trim((string)input('owner_name', $user['account_owner'] ?? $user['name'] ?? '')), 0, 80);
$tfaPin    = trim((string)input('tfa_pin', ''));

if ($sheba !== '' && !str_starts_with($sheba, 'IR')) {
    $sheba = 'IR' . $sheba;
}

$minW = (int)getSetting('min_withdraw', 50000);
$maxW = (int)getSetting('max_withdraw', 10000000);

if ($amount < $minW) fail('حداقل مبلغ قابل برداشت ' . number_format($minW) . ' تومان است');
if ($amount > $maxW) fail('حداکثر مبلغ هر درخواست برداشت ' . number_format($maxW) . ' تومان است');
if (!Security::isValidSheba($sheba)) {
    fail('شماره شبا نامعتبر است. شبا باید با IR شروع شده و شامل ۲۴ رقم باشد.');
}
if (mb_strlen($ownerName) < 3) {
    fail('وارد کردن نام صاحب حساب بانکی الزامی است');
}

// در صورتی که کاربر تایید دومرحله‌ای فعال دارد، بررسی پین امنیتی برای برداشت
if (!empty($user['tfa_enabled']) && !empty($user['tfa_pin_hash'])) {
    if ($tfaPin === '' || !password_verify($tfaPin, $user['tfa_pin_hash'])) {
        fail('برای ثبت درخواست برداشت، وارد کردن رمز امنیتی دومرحله‌ای صحیح الزامی است', 401);
    }
}

try {
    DB::begin();
    // قفل ردیف کاربر برای جلوگیری از ثبت هم‌زمان چند درخواست برداشت با یک موجودی
    $w = Ledger::lockUserWallet((int)$user['id']);
    if ($w['balance'] < $amount) {
        DB::rollback();
        fail('موجودی قابل برداشت شما کافی نیست (موجودی: ' . number_format($w['balance']) . ' تومان)');
    }

    // جلوگیری از ثبت درخواست تکراری در ۳۰ ثانیه اخیر
    $recentW = DB::val(
        'SELECT id FROM withdrawals WHERE user_id=? AND amount=? AND created_at > ? LIMIT 1',
        [$user['id'], $amount, date('Y-m-d H:i:s', time() - 30)]
    );
    if ($recentW) {
        DB::rollback();
        fail('این درخواست برداشت لحظاتی پیش ثبت شده است', 409);
    }

    $newBal     = $w['balance'] - $amount;
    $newPending = $w['pending'] + $amount;
    $now        = date('Y-m-d H:i:s');

    DB::run('UPDATE users SET balance=?, pending=? WHERE id=?', [$newBal, $newPending, $user['id']]);
    DB::run(
        "INSERT INTO withdrawals (user_id, amount, fee_amount, net_amount, sheba, bank_name, owner_name, status, created_at)
         VALUES (?, ?, 0, ?, ?, ?, ?, 'wait', ?)",
        [$user['id'], $amount, $amount, $sheba, $bankName, $ownerName, $now]
    );
    $wId = (int)DB::lastId();

    Ledger::recordTransaction([
        'user_id'         => (int)$user['id'],
        'type'            => 'withdraw',
        'amount'          => -$amount,
        'balance_before'  => $w['balance'],
        'balance_after'   => $newBal,
        'locked_before'   => $w['locked'],
        'locked_after'    => $w['locked'],
        'reference_type'  => 'withdrawal',
        'reference_id'    => $wId,
        'idempotency_key' => 'withdraw_req_' . $wId,
        'description'     => 'ثبت درخواست برداشت وجه #' . $wId . ' (' . $bankName . ')',
        'status'          => 'done',
        'actor_id'        => (int)$user['id'],
    ]);

    Security::audit((int)$user['id'], 'wallet.withdraw_request', 'withdrawal', $wId, ['amount' => $amount, 'sheba' => $sheba]);
    DB::commit();

    ok(['withdrawal_id' => $wId, 'balance_after' => $newBal, 'pending_after' => $newPending], 201);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در ثبت درخواست برداشت', $e);
}
