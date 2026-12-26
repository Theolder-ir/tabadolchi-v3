<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin = requireAdmin('ads.review');

$adId      = (int)($_GET['adId'] ?? 0);
$decision  = trim((string)input('decision', ''));
$adminNote = mb_substr(trim((string)input('admin_note', '')), 0, 400);

if (!in_array($decision, ['approved', 'rejected', 'revision', 'paused'], true)) {
    fail('تصمیم مدیریتی نامعتبر است');
}
if (in_array($decision, ['rejected', 'revision'], true) && mb_strlen($adminNote) < 3) {
    fail('لطفاً علت رد یا موارد نیازمند اصلاح را برای آگهی‌دهنده بنویسید');
}

try {
    DB::begin();
    $ad = DB::rowForUpdate('SELECT * FROM ads WHERE id=? LIMIT 1', [$adId]);
    if (!$ad) {
        DB::rollback();
        fail('آگهی یافت نشد', 404);
    }

    // جلوگیری از استرداد مجدد بودجه در صورتی که آگهی قبلاً رد یا لغو شده باشد
    if ($ad['status'] === 'rejected' && $decision === 'rejected') {
        DB::rollback();
        fail('این آگهی قبلاً رد و تسویه شده است', 409);
    }

    DB::run('UPDATE ads SET status=?, admin_note=? WHERE id=?', [$decision, $adminNote, $adId]);

    if ($decision === 'rejected') {
        $refund = (int)$ad['budget_locked'] + (int)$ad['fee_paid'] + (int)$ad['promote_paid'];
        if ($refund > 0) {
            $ownerW = Ledger::lockUserWallet((int)$ad['owner_id']);
            $newBal = $ownerW['balance'] + $refund;
            $newLck = max(0, $ownerW['locked'] - (int)$ad['budget_locked']);

            DB::run('UPDATE users SET balance=?, locked=? WHERE id=?', [$newBal, $newLck, $ad['owner_id']]);
            DB::run('UPDATE ads SET budget_locked=0 WHERE id=?', [$adId]);

            Ledger::recordTransaction([
                'user_id'         => (int)$ad['owner_id'],
                'type'            => 'refund',
                'amount'          => $refund,
                'balance_before'  => $ownerW['balance'],
                'balance_after'   => $newBal,
                'locked_before'   => $ownerW['locked'],
                'locked_after'    => $newLck,
                'reference_type'  => 'ad',
                'reference_id'    => $adId,
                'idempotency_key' => 'admin_ad_reject_' . $adId . '_' . time(),
                'description'     => 'استرداد کامل بودجه و کارمزد آگهی ردشده #' . $adId,
                'status'          => 'done',
                'actor_id'        => (int)$admin['id'],
            ]);
        }
    }

    $statusTitles = [
        'approved' => ['ok',   'آگهی شما تایید و منتشر شد ✅'],
        'rejected' => ['warn', 'آگهی شما رد شد ❌'],
        'revision' => ['warn', 'آگهی شما نیازمند اصلاح است ✏️'],
        'paused'   => ['info', 'آگهی شما توسط مدیریت متوقف شد ⏸'],
    ];
    [$icon, $title] = $statusTitles[$decision];
    $body = 'آگهی «' . $ad['title'] . '»' . ($adminNote ? ': ' . $adminNote : '');
    notify((int)$ad['owner_id'], $icon, $title, $body);

    // ارسال اعلان ویژه در صورت فعال بودن گزینه Push هنگام تایید
    if ($decision === 'approved' && (int)$ad['has_push'] === 1) {
        $all = DB::rows("SELECT id FROM users WHERE status='active' AND notif_promotional=1 AND id<>?", [$ad['owner_id']]);
        foreach ($all as $u) {
            notify((int)$u['id'], 'ad', 'آگهی ویژه 📣', $ad['title'], 'promotional');
        }
    }

    Security::audit((int)$admin['id'], 'ad.review_' . $decision, 'ad', $adId, ['decision' => $decision], $adminNote);
    DB::commit();
    ok(['status' => $decision]);
} catch (Throwable $e) {
    DB::rollback();
    fail('خطا در بررسی آگهی: ' . $e->getMessage(), 500);
}
