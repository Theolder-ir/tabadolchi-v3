<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$authority = trim((string)($_GET['Authority'] ?? $_GET['auth'] ?? ''));
$status    = trim((string)($_GET['Status'] ?? ''));
$isFake    = str_starts_with($authority, 'FAKE_');
$appUrl    = rtrim(SITE_URL, '/') . '/frontend/';

// جلوگیری کامل از جعل پرداخت آزمایشی در محیط عملیاتی (Production)
if ($isFake && !DEV_MODE) {
    Security::audit(null, 'payment.fake_attempt_in_prod', 'authority', $authority);
    header('Location: ' . $appUrl . '?payment=failed&reason=forbidden');
    exit;
}

if ($authority === '' || (!$isFake && $status !== 'OK')) {
    if ($authority !== '') {
        DB::run("UPDATE transactions SET status='failed' WHERE ref_id=? AND status='pending'", [$authority]);
        try {
            DB::run("UPDATE payment_orders SET status='failed' WHERE authority=? AND status='pending'", [$authority]);
        } catch (Throwable $e) {}
    }
    header('Location: ' . $appUrl . '?payment=failed');
    exit;
}

try {
    DB::begin();
    // قفل ردیف تراکنش برای جلوگیری از افزایش دوبرابری موجودی در صورت Callback تکراری هم‌زمان
    $tx = DB::rowForUpdate("SELECT * FROM transactions WHERE ref_id=? LIMIT 1", [$authority]);
    if (!$tx) {
        DB::rollback();
        header('Location: ' . $appUrl . '?payment=failed&reason=not_found');
        exit;
    }

    // اگر قبلاً تایید شده باشد (Idempotency در برابر رفرش صفحه Callback)
    if ($tx['status'] === 'done') {
        DB::commit();
        header('Location: ' . $appUrl . '?payment=success&amount=' . $tx['amount']);
        exit;
    }

    if ($tx['status'] !== 'pending') {
        DB::rollback();
        header('Location: ' . $appUrl . '?payment=failed');
        exit;
    }

    $amount = (int)$tx['amount'];
    if (!$isFake) {
        $verify = zarinpalVerify($authority, $amount);
        $code   = (int)($verify['code'] ?? 0);
        if ($code !== 100 && $code !== 101) {
            DB::run("UPDATE transactions SET status='failed' WHERE id=?", [$tx['id']]);
            try {
                DB::run("UPDATE payment_orders SET status='failed' WHERE authority=?", [$authority]);
            } catch (Throwable $e) {}
            DB::commit();
            header('Location: ' . $appUrl . '?payment=failed');
            exit;
        }
        $refId = (string)($verify['ref_id'] ?? $authority);
    } else {
        $refId = 'TEST-REF-' . substr(hash('sha256', $authority), 0, 10);
    }

    $w      = Ledger::lockUserWallet((int)$tx['user_id']);
    $newBal = $w['balance'] + $amount;
    $now    = date('Y-m-d H:i:s');

    DB::run('UPDATE users SET balance=? WHERE id=?', [$newBal, $tx['user_id']]);
    DB::run(
        "UPDATE transactions SET status='done', balance_before=?, balance_after=?, ref_id=? WHERE id=?",
        [$w['balance'], $newBal, $refId, $tx['id']]
    );

    try {
        DB::run(
            "UPDATE payment_orders SET status='verified', ref_id=?, verified_at=? WHERE authority=?",
            [$refId, $now, $authority]
        );
    } catch (Throwable $e) {}

    notify(
        (int)$tx['user_id'],
        'money',
        'کیف‌پول با موفقیت شارژ شد 💳',
        number_format($amount) . ' تومان به موجودی شما اضافه گردید (کد پیگیری: ' . $refId . ')'
    );
    Security::audit((int)$tx['user_id'], 'wallet.charge_verified', 'transaction', $tx['id'], ['amount' => $amount, 'ref_id' => $refId]);
    DB::commit();

    header('Location: ' . $appUrl . '?payment=success&amount=' . $amount . '&ref=' . urlencode($refId));
    exit;
} catch (Throwable $e) {
    DB::rollback();
    error_log('charge_verify error: ' . $e->getMessage());
    header('Location: ' . $appUrl . '?payment=failed');
    exit;
}
