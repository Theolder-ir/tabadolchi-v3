<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin  = requireAdmin('disputes.resolve');
$dId    = (int)($_GET['dId'] ?? 0);
$winner = trim((string)input('winner', ''));
$note   = mb_substr(trim((string)input('admin_note', '')), 0, 400);

if (!in_array($winner, ['doer', 'owner'], true)) {
    fail('برنده داوری باید مشخص شود (doer یا owner)');
}

try {
    DB::begin();
    $dRow = DB::rowForUpdate("SELECT * FROM disputes WHERE id=? AND status='open' LIMIT 1", [$dId]);
    if (!$dRow) {
        DB::rollback();
        fail('پرونده اختلاف یافت نشد یا قبلاً مختومه شده است', 404);
    }

    $d = DB::row(
        "SELECT d.*, t.doer_id, t.ad_id, a.owner_id, a.reward_amount, a.reward_type, a.title ad_title
         FROM disputes d
         JOIN tasks t ON t.id = d.task_id
         JOIN ads a   ON a.id = t.ad_id
         WHERE d.id=? LIMIT 1",
        [$dId]
    );

    $now = date('Y-m-d H:i:s');
    DB::run(
        "UPDATE disputes SET status='resolved', winner=?, admin_id=?, admin_note=?, resolved_at=? WHERE id=?",
        [$winner, $admin['id'], $note, $now, $dId]
    );

    if ($winner === 'doer') {
        $grossReward = $d['reward_type'] !== 'swap' ? (int)$d['reward_amount'] : 0;
        $commPct     = (int)getSetting('platform_commission', 5);
        $settle      = Ledger::settleTaskReward(
            (int)$d['ad_id'],
            (int)$d['task_id'],
            (int)$d['owner_id'],
            (int)$d['doer_id'],
            $grossReward,
            $commPct,
            $d['ad_title'],
            (int)$admin['id']
        );

        DB::run(
            "UPDATE tasks SET status='done', reward_paid=?, commission_fee=?, reviewed_at=?, updated_at=? WHERE id=?",
            [$settle['net_reward'], $settle['commission'], $now, $now, $d['task_id']]
        );
        DB::run('UPDATE ads SET done=done+1 WHERE id=?', [$d['ad_id']]);

        notify((int)$d['doer_id'], 'ok', 'رای داوری به نفع شما صادر شد ⚖️', 'پاداش تسک «' . $d['ad_title'] . '» به کیف‌پول شما واریز گردید.');
        notify((int)$d['owner_id'], 'warn', 'نتیجه داوری اختلاف ⚖️', 'اختلاف تسک «' . $d['ad_title'] . '» بررسی و حق به انجام‌دهنده داده شد.');
        checkAchievements((int)$d['doer_id']);
        settleAd((int)$d['ad_id']);
    } else {
        DB::run("UPDATE tasks SET status='rejected', updated_at=? WHERE id=?", [$now, $d['task_id']]);
        notify((int)$d['owner_id'], 'ok', 'رای داوری به نفع شما صادر شد ⚖️', 'رد تسک در آگهی «' . $d['ad_title'] . '» توسط داوری تایید شد.');
        notify((int)$d['doer_id'], 'warn', 'نتیجه داوری اختلاف ⚖️', 'اعتراض شما برای تسک «' . $d['ad_title'] . '» وارد دانسته نشد' . ($note ? ': ' . $note : ''));
    }

    Security::audit((int)$admin['id'], 'dispute.resolve', 'dispute', $dId, ['winner' => $winner, 'task_id' => $d['task_id']], $note);
    DB::commit();
    ok(['winner' => $winner]);
} catch (Throwable $e) {
    DB::rollback();
    fail('خطا در صدور رای اختلاف: ' . $e->getMessage(), 500);
}
