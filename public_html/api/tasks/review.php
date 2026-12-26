<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user   = requireAuth();
$taskId = (int)($_GET['taskId'] ?? 0);
$adId   = (int)($_GET['adId'] ?? 0);

$decision  = trim((string)input('decision', ''));
$ownerNote = mb_substr(trim((string)input('owner_note', '')), 0, 400);
if (!in_array($decision, ['approved', 'rejected'], true)) fail('تصمیم نامعتبر است');
if ($decision === 'rejected' && mb_strlen($ownerNote) < 3) {
    fail('لطفاً علت رد مدرک را به صورت شفاف برای انجام‌دهنده بنویسید');
}

try {
    DB::begin();
    $task = DB::rowForUpdate('SELECT * FROM tasks WHERE id=? LIMIT 1', [$taskId]);
    if (!$task || (int)$task['ad_id'] !== $adId) {
        DB::rollback();
        fail('تسک یافت نشد', 404);
    }
    if ($task['status'] !== 'wait') {
        DB::rollback();
        fail('این تسک قبلاً بررسی شده یا در وضعیت انتظار تایید نیست', 409);
    }

    $ad = DB::rowForUpdate('SELECT * FROM ads WHERE id=? AND owner_id=? LIMIT 1', [$adId, $user['id']]);
    if (!$ad) {
        DB::rollback();
        fail('شما مالک این آگهی نیستید', 403);
    }

    $now = date('Y-m-d H:i:s');

    if ($decision === 'approved') {
        $grossReward = $ad['reward_type'] !== 'swap' ? (int)$ad['reward_amount'] : 0;
        $commPct     = (int)getSetting('platform_commission', 5);

        $settle = Ledger::settleTaskReward(
            $adId,
            $taskId,
            (int)$ad['owner_id'],
            (int)$task['doer_id'],
            $grossReward,
            $commPct,
            $ad['title'],
            (int)$user['id']
        );

        DB::run(
            "UPDATE tasks SET status='done', owner_note=?, reward_paid=?, commission_fee=?, reviewed_at=?, updated_at=? WHERE id=?",
            [$ownerNote, $settle['net_reward'], $settle['commission'], $now, $now, $taskId]
        );
        DB::run('UPDATE ads SET done=done+1 WHERE id=?', [$adId]);

        notify((int)$task['doer_id'], 'ok', 'تسک شما تایید شد ✅', 'پاداش آگهی «' . $ad['title'] . '» به کیف‌پول شما واریز شد.');
        checkAchievements((int)$task['doer_id']);
        settleAd($adId);
    } else {
        DB::run(
            "UPDATE tasks SET status='rejected', owner_note=?, reviewed_at=?, updated_at=? WHERE id=?",
            [$ownerNote, $now, $now, $taskId]
        );
        notify(
            (int)$task['doer_id'],
            'warn',
            'تسک شما رد شد ⚠️',
            'کارفرما مدرک آگهی «' . $ad['title'] . '» را رد کرد: ' . $ownerNote . ' (می‌توانید مدرک را اصلاح یا اعتراض ثبت کنید)'
        );
    }

    try {
        DB::run(
            'INSERT INTO task_events (task_id, actor_id, from_status, to_status, note, created_at) VALUES (?,?,?,?,?,?)',
            [$taskId, $user['id'], 'wait', $decision === 'approved' ? 'done' : 'rejected', $ownerNote, $now]
        );
    } catch (Throwable $e) {}

    DB::commit();
    ok(['status' => $decision === 'approved' ? 'done' : 'rejected']);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در بررسی تسک', $e);
}
