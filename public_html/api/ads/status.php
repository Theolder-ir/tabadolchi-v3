<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user   = requireAuth();
$adId   = (int)($_GET['adId'] ?? 0);
$action = trim((string)input('action', 'toggle'));

try {
    DB::begin();
    $ad = DB::rowForUpdate('SELECT * FROM ads WHERE id=? AND owner_id=? LIMIT 1', [$adId, $user['id']]);
    if (!$ad) {
        DB::rollback();
        fail('آگهی یافت نشد', 404);
    }

    // ۱. لغو کامل آگهی و استرداد بودجه باقیمانده (فقط در صورتی که تسک در انتظار بررسی یا اختلاف باز نداشته باشد)
    if ($action === 'cancel') {
        if (in_array($ad['status'], ['completed', 'cancelled', 'rejected'], true)) {
            DB::rollback();
            fail('این آگهی قابل لغو نیست');
        }
        $activeTasks = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE ad_id=? AND status IN ('wait','dispute')", [$adId]);
        if ($activeTasks > 0) {
            DB::rollback();
            fail('تا زمان تعیین تکلیف تسک‌های در انتظار بررسی یا اختلاف، امکان لغو آگهی وجود ندارد');
        }

        $refund = (int)$ad['budget_locked'];
        if ($ad['status'] === 'pending') {
            $refund += (int)$ad['fee_paid'] + (int)$ad['promote_paid'];
        }

        DB::run("UPDATE ads SET status='cancelled', budget_locked=0 WHERE id=?", [$adId]);
        DB::run("UPDATE tasks SET status='cancelled' WHERE ad_id=? AND status='progress'", [$adId]);

        if ($refund > 0) {
            $w = Ledger::lockUserWallet((int)$user['id']);
            $newBal = $w['balance'] + $refund;
            $newLck = max(0, $w['locked'] - (int)$ad['budget_locked']);
            DB::run('UPDATE users SET balance=?, locked=? WHERE id=?', [$newBal, $newLck, $user['id']]);
            Ledger::recordTransaction([
                'user_id'         => (int)$user['id'],
                'type'            => 'refund',
                'amount'          => $refund,
                'balance_before'  => $w['balance'],
                'balance_after'   => $newBal,
                'locked_before'   => $w['locked'],
                'locked_after'    => $newLck,
                'reference_type'  => 'ad',
                'reference_id'    => $adId,
                'idempotency_key' => 'ad_cancel_' . $adId,
                'description'     => 'استرداد بودجه باقیمانده لغو آگهی #' . $adId,
                'status'          => 'done',
                'actor_id'        => (int)$user['id'],
            ]);
        }

        Security::audit((int)$user['id'], 'ad.cancel', 'ad', $adId, ['refund' => $refund]);
        DB::commit();
        ok(['status' => 'cancelled', 'refunded' => $refund]);
    }

    // ۲. ویرایش و ارسال مجدد آگهی ردشده یا نیازمند اصلاح
    if ($action === 'resubmit') {
        if (!in_array($ad['status'], ['rejected', 'revision', 'pending'], true)) {
            DB::rollback();
            fail('فقط آگهی‌های در انتظار یا نیازمند اصلاح قابل ویرایش و ارسال مجدد هستند');
        }
        $title = trim((string)input('title', $ad['title']));
        $desc  = trim((string)input('description', $ad['description']));
        $link  = safeUrl(input('link', $ad['link']));
        if (mb_strlen($title) < 4 || $link === '') {
            DB::rollback();
            fail('عنوان و لینک معتبر الزامی است');
        }
        DB::run(
            "UPDATE ads SET title=?, description=?, link=?, status='pending', admin_note=NULL WHERE id=?",
            [$title, $desc, $link, $adId]
        );
        Security::audit((int)$user['id'], 'ad.resubmit', 'ad', $adId);
        DB::commit();
        ok(['status' => 'pending']);
    }

    // ۳. توقف / فعال‌سازی مجدد
    if (!in_array($ad['status'], ['approved', 'paused'], true)) {
        DB::rollback();
        fail('وضعیت فعلی آگهی قابل توقف یا ادامه نیست');
    }

    $new = $ad['status'] === 'approved' ? 'paused' : 'approved';
    DB::run('UPDATE ads SET status=? WHERE id=?', [$new, $adId]);
    Security::audit((int)$user['id'], 'ad.toggle_status', 'ad', $adId, ['new_status' => $new]);
    DB::commit();
    ok(['status' => $new]);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در تغییر وضعیت آگهی', $e);
}
