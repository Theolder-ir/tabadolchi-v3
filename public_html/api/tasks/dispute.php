<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user   = requireAuth();
$taskId = (int)($_GET['taskId'] ?? 0);
$reason = mb_substr(trim((string)input('reason', '')), 0, 800);

if (mb_strlen($reason) < 5) {
    fail('لطفاً شرح کاملی از علت اعتراض خود وارد کنید');
}

try {
    DB::begin();
    $task = DB::rowForUpdate("SELECT * FROM tasks WHERE id=? AND doer_id=? AND status='rejected' LIMIT 1", [$taskId, $user['id']]);
    if (!$task) {
        DB::rollback();
        fail('تسک یافت نشد یا در وضعیت قابل اعتراض نیست', 404);
    }

    $exists = DB::val('SELECT id FROM disputes WHERE task_id=?', [$taskId]);
    if ($exists) {
        DB::rollback();
        fail('برای این تسک قبلاً اعتراض ثبت شده است', 409);
    }

    $now = date('Y-m-d H:i:s');
    DB::run("UPDATE tasks SET status='dispute', updated_at=? WHERE id=?", [$now, $taskId]);
    DB::run(
        "INSERT INTO disputes (task_id, raised_by, priority, reason, status, created_at) VALUES (?,?,'medium',?,'open',?)",
        [$taskId, $user['id'], $reason, $now]
    );
    $dId = (int)DB::lastId();

    try {
        DB::run(
            'INSERT INTO task_events (task_id, actor_id, from_status, to_status, note, created_at) VALUES (?,?,?,?,?,?)',
            [$taskId, $user['id'], 'rejected', 'dispute', $reason, $now]
        );
    } catch (Throwable $e) {}

    Security::audit((int)$user['id'], 'task.dispute_raise', 'dispute', $dId, ['task_id' => $taskId]);
    DB::commit();
    ok(['dispute_id' => $dId], 201);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در ثبت اعتراض', $e);
}
