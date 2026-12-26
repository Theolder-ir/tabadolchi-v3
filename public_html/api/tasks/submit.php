<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user   = requireAuth();
$taskId = (int)($_GET['taskId'] ?? 0);
$adId   = (int)($_GET['adId'] ?? 0);

try {
    DB::begin();
    $task = DB::rowForUpdate(
        "SELECT * FROM tasks WHERE id=? AND doer_id=? AND status IN ('progress','rejected') LIMIT 1",
        [$taskId, $user['id']]
    );
    if (!$task) {
        DB::rollback();
        fail('تسک یافت نشد یا در وضعیت قابل ارسال مدرک نیست', 404);
    }
    if ($task['status'] === 'rejected' && (int)($task['resubmit_count'] ?? 0) >= 1) {
        DB::rollback();
        fail('سقف ارسال مجدد مدرک برای این تسک به پایان رسیده است. در صورت اعتراض می‌توانید درخواست داوری ثبت کنید.');
    }

    if ((int)$task['ad_id'] !== $adId) {
        DB::rollback();
        fail('تسک با آگهی مطابقت ندارد', 404);
    }
    if ($task['status'] === 'progress' && !empty($task['deadline_at']) && strtotime($task['deadline_at']) < time()) {
        DB::run("UPDATE tasks SET status='expired', updated_at=? WHERE id=?", [date('Y-m-d H:i:s'), $taskId]);
        DB::commit();
        fail('مهلت انجام این تسک به پایان رسیده است. در صورت وجود ظرفیت می‌توانید دوباره شروع کنید.', 410);
    }

    $ad = DB::rowForUpdate('SELECT * FROM ads WHERE id=? LIMIT 1', [$task['ad_id']]);
    if (!$ad || (int)$ad['done'] >= (int)$ad['need']) {
        DB::rollback();
        fail('ظرفیت این آگهی تکمیل شده است');
    }

    $proofUrl  = safeUrl(input('proof_url', ''));
    $proofCode = trim((string)input('proof_code', ''));
    $doerNote  = mb_substr(trim((string)input('doer_note', '')), 0, 400);

    // پشتیبانی از آپلود مستقیم تصویر اسکرین‌شات مدرک
    $proofFileUrl = saveUploadedImage('proof_file', 'proof_' . $taskId, 1280);
    if ($proofFileUrl) {
        $proofUrl = $proofFileUrl;
    }

    if ($ad['verify_method'] === 'screenshot' && $proofUrl === '' && $doerNote === '') {
        DB::rollback();
        fail('برای این تسک ارسال لینک اسکرین‌شات یا توضیحات مدرک الزامی است');
    }

    $now = date('Y-m-d H:i:s');
    $resubmitInc = $task['status'] === 'rejected' ? 1 : 0;

    // اگر روش تایید با کد مخفی باشد و کد صحیح وارد شده باشد، به صورت خودکار تایید و تسویه شود
    $autoApprove = false;
    if ($ad['verify_method'] === 'code' && !empty($ad['secret_code'])) {
        if ($proofCode === '') {
            DB::rollback();
            fail('وارد کردن کد تایید تسک الزامی است');
        }
        if (hash_equals(trim($ad['secret_code']), $proofCode)) {
            $autoApprove = true;
        }
    }

    if ($autoApprove) {
        $grossReward = $ad['reward_type'] !== 'swap' ? (int)$ad['reward_amount'] : 0;
        $commPct     = (int)getSetting('platform_commission', 5);
        $settle      = Ledger::settleTaskReward(
            (int)$ad['id'],
            $taskId,
            (int)$ad['owner_id'],
            (int)$user['id'],
            $grossReward,
            $commPct,
            $ad['title'],
            (int)$user['id']
        );

        DB::run(
            "UPDATE tasks SET status='done', proof_url=?, proof_code=?, doer_note=?, reward_paid=?, commission_fee=?, submitted_at=?, reviewed_at=?, updated_at=? WHERE id=?",
            [$proofUrl ?: null, $proofCode, $doerNote, $settle['net_reward'], $settle['commission'], $now, $now, $now, $taskId]
        );
        DB::run('UPDATE ads SET done=done+1 WHERE id=?', [$ad['id']]);
        notify((int)$user['id'], 'ok', 'تایید خودکار با کد صحیح ⚡', 'پاداش تسک «' . $ad['title'] . '» به کیف‌پول شما واریز شد.');
        checkAchievements((int)$user['id']);
        settleAd((int)$ad['id']);
        DB::commit();
        ok(['auto_approved' => true, 'reward_paid' => $settle['net_reward']]);
    }

    DB::run(
        "UPDATE tasks SET status='wait', proof_url=?, proof_code=?, doer_note=?, resubmit_count=resubmit_count+?, submitted_at=?, updated_at=? WHERE id=?",
        [$proofUrl ?: null, $proofCode ?: null, $doerNote, $resubmitInc, $now, $now, $taskId]
    );

    try {
        DB::run(
            'INSERT INTO task_events (task_id, actor_id, from_status, to_status, note, created_at) VALUES (?,?,?,?,?,?)',
            [$taskId, $user['id'], $task['status'], 'wait', $doerNote ?: 'ارسال مدرک انجام تسک', $now]
        );
    } catch (Throwable $e) {}

    notify((int)$ad['owner_id'], 'info', 'مدرک جدید برای آگهی شما 📥', 'یک کاربر مدرک انجام تسک «' . $ad['title'] . '» را ارسال کرد.');
    DB::commit();
    ok(['status' => 'wait']);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در ثبت مدرک', $e);
}
