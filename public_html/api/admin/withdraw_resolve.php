<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin = requireAdmin('withdrawals.resolve');

$wId         = (int)($_GET['wId'] ?? 0);
$decision    = trim((string)input('decision', ''));
$trackingRef = mb_substr(trim((string)input('tracking_ref', '')), 0, 80);
$note        = mb_substr(trim((string)input('admin_note', '')), 0, 300);

if (!in_array($decision, ['paid', 'rejected'], true)) {
    fail('تصمیم نامعتبر است');
}
if ($decision === 'rejected' && mb_strlen($note) < 3) {
    fail('لطفاً علت رد درخواست برداشت را ذکر کنید');
}

try {
    DB::begin();
    $w = DB::rowForUpdate("SELECT * FROM withdrawals WHERE id=? AND status='wait' LIMIT 1", [$wId]);
    if (!$w) {
        DB::rollback();
        fail('درخواست برداشت یافت نشد یا قبلاً تعیین تکلیف شده است', 404);
    }

    $userWallet = Ledger::lockUserWallet((int)$w['user_id']);
    $paidAt     = $decision === 'paid' ? date('Y-m-d H:i:s') : null;

    DB::run(
        'UPDATE withdrawals SET status=?, tracking_ref=?, admin_id=?, admin_note=?, paid_at=? WHERE id=?',
        [$decision, $trackingRef ?: null, $admin['id'], $note, $paidAt, $wId]
    );

    $newPending = max(0, $userWallet['pending'] - (int)$w['amount']);
    $newBal     = $userWallet['balance'];

    if ($decision === 'rejected') {
        $newBal += (int)$w['amount'];
        Ledger::recordTransaction([
            'user_id'         => (int)$w['user_id'],
            'type'            => 'refund',
            'amount'          => (int)$w['amount'],
            'balance_before'  => $userWallet['balance'],
            'balance_after'   => $newBal,
            'locked_before'   => $userWallet['locked'],
            'locked_after'    => $userWallet['locked'],
            'reference_type'  => 'withdrawal',
            'reference_id'    => $wId,
            'idempotency_key' => 'withdraw_reject_' . $wId,
            'description'     => 'استرداد وجه برداشت ردشده #' . $wId . ($note ? ': ' . $note : ''),
            'status'          => 'done',
            'actor_id'        => (int)$admin['id'],
        ]);
    }

    DB::run('UPDATE users SET balance=?, pending=? WHERE id=?', [$newBal, $newPending, $w['user_id']]);

    $icon  = $decision === 'paid' ? 'money' : 'warn';
    $title = $decision === 'paid' ? 'مبلغ برداشت به حساب شما واریز شد 💸' : 'درخواست برداشت رد و به کیف‌پول بازگشت ⚠️';
    $body  = number_format((int)$w['amount']) . ' تومان ' . ($decision === 'paid' ? 'پرداخت شد' : 'رد شد')
           . ($trackingRef ? ' (کد پیگیری پایا/ساتنا: ' . $trackingRef . ')' : '')
           . ($note ? ' — ' . $note : '');
    notify((int)$w['user_id'], $icon, $title, $body);

    Security::audit((int)$admin['id'], 'withdrawal.' . $decision, 'withdrawal', $wId, ['amount' => $w['amount'], 'tracking_ref' => $trackingRef], $note);
    DB::commit();
    ok(['status' => $decision]);
} catch (Throwable $e) {
    DB::rollback();
    fail('خطا در پردازش برداشت: ' . $e->getMessage(), 500);
}
