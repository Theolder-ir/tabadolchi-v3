<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();
$adId = (int)($_GET['adId'] ?? 0);

try {
    DB::begin();
    $ad = DB::rowForUpdate("SELECT * FROM ads WHERE id=? AND status='approved' LIMIT 1", [$adId]);
    if (!$ad) {
        DB::rollback();
        fail('آگهی یافت نشد یا در حال حاضر فعال نیست', 404);
    }
    if ((int)$ad['owner_id'] === (int)$user['id']) {
        DB::rollback();
        fail('شما نمی‌توانید تسک آگهی خودتان را انجام دهید');
    }
    if ((int)$ad['done'] >= (int)$ad['need']) {
        DB::rollback();
        fail('ظرفیت این آگهی تکمیل شده است');
    }
    if (!empty($ad['min_reputation']) && (int)$user['reputation'] < (int)$ad['min_reputation']) {
        DB::rollback();
        fail('حداقل اعتبار موردنیاز برای این تسک ' . $ad['min_reputation'] . '٪ است (اعتبار شما: ' . $user['reputation'] . '٪)');
    }

    if (!empty($ad['expires_at']) && strtotime($ad['expires_at']) < time()) {
        DB::rollback();
        fail('مهلت این آگهی به پایان رسیده است', 410);
    }

    // آزادسازی تسک‌های منقضی‌شده (مهلت انجام گذشته و مدرکی ارسال نشده) تا ظرفیت آگهی نسوزد
    DB::run(
        "UPDATE tasks SET status='expired', updated_at=? WHERE ad_id=? AND status='progress' AND deadline_at IS NOT NULL AND deadline_at < ?",
        [date('Y-m-d H:i:s'), $adId, date('Y-m-d H:i:s')]
    );

    // رزرو ظرفیت: تسک‌های در حال انجام/در انتظار بررسی هم سهمی از ظرفیت را اشغال می‌کنند
    $activeSlots = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE ad_id=? AND status IN ('progress','wait')", [$adId]);
    if ((int)$ad['done'] + $activeSlots >= (int)$ad['need']) {
        DB::rollback();
        fail('ظرفیت این آگهی موقتاً توسط کاربران دیگر رزرو شده است. کمی بعد دوباره سر بزنید.', 409);
    }

    // سقف تسک روزانه (برای VIP از پلن اشتراک، برای کاربران عادی از تنظیمات؛ ۰ = نامحدود)
    $dailyLimit = (int)getSetting('daily_task_limit_free', 0);
    if (!empty($user['is_vip']) && !empty($user['vip_plan'])) {
        $vpl = DB::val('SELECT daily_task_limit FROM vip_plans WHERE code=? LIMIT 1', [$user['vip_plan']]);
        if ($vpl !== null) $dailyLimit = (int)$vpl;
    }
    if ($dailyLimit > 0) {
        $todayCount = (int)DB::val('SELECT COUNT(*) FROM tasks WHERE doer_id=? AND created_at >= ?', [$user['id'], date('Y-m-d 00:00:00')]);
        if ($todayCount >= $dailyLimit) {
            DB::rollback();
            fail('به سقف ' . $dailyLimit . ' تسک روزانه رسیده‌اید. فردا دوباره امتحان کنید یا اشتراک خود را ارتقا دهید.', 429);
        }
    }

    $existing = DB::row('SELECT id, status FROM tasks WHERE ad_id=? AND doer_id=? LIMIT 1', [$adId, $user['id']]);
    if ($existing && $existing['status'] !== 'expired') {
        DB::rollback();
        fail('شما قبلاً این تسک را شروع کرده‌اید', 409);
    }

    $hours    = max(1, (int)($ad['max_time_hours'] ?? 24));
    $deadline = date('Y-m-d H:i:s', time() + ($hours * 3600));
    $now      = date('Y-m-d H:i:s');

    if ($existing) {
        // شروع مجدد تسکی که مهلتش گذشته بود
        DB::run(
            "UPDATE tasks SET status='progress', deadline_at=?, proof_url=NULL, proof_code=NULL, submitted_at=NULL, updated_at=? WHERE id=?",
            [$deadline, $now, $existing['id']]
        );
        $taskId = (int)$existing['id'];
    } else {
        DB::run(
            "INSERT INTO tasks (ad_id, doer_id, status, deadline_at, created_at, updated_at)
             VALUES (?, ?, 'progress', ?, ?, ?)",
            [$adId, $user['id'], $deadline, $now, $now]
        );
        $taskId = (int)DB::lastId();
    }

    try {
        DB::run(
            'INSERT INTO task_events (task_id, actor_id, from_status, to_status, note, created_at) VALUES (?,?,?,?,?,?)',
            [$taskId, $user['id'], null, 'progress', 'شروع انجام تسک توسط کاربر', $now]
        );
    } catch (Throwable $e) {}

    DB::commit();
    ok(['task_id' => $taskId, 'deadline_at' => $deadline], 201);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در شروع تسک', $e);
}
