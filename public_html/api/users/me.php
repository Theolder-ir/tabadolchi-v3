<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$id   = (int)$user['id'];

$adsCount    = (int)DB::val('SELECT COUNT(*) FROM ads WHERE owner_id=?', [$id]);
$tasksDone   = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE doer_id=? AND status='done'", [$id]);
$tasksActive = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE doer_id=? AND status IN ('progress','wait')", [$id]);
$totalEarned = (int)DB::val("SELECT COALESCE(SUM(reward_paid),0) FROM tasks WHERE doer_id=? AND status='done'", [$id]);
$todayStart  = date('Y-m-d 00:00:00');
$todayEarned = (int)DB::val(
    "SELECT COALESCE(SUM(amount),0) FROM transactions WHERE user_id=? AND type IN ('reward','dispute_credit','referral_bonus') AND status='done' AND created_at >= ?",
    [$id, $todayStart]
);

$pendingReviewCount = (int)DB::val(
    "SELECT COUNT(*) FROM tasks t JOIN ads a ON a.id=t.ad_id WHERE a.owner_id=? AND t.status='wait'",
    [$id]
);

$achs = DB::rows(
    "SELECT a.code, a.emoji, a.title, a.description,
            (ua.user_id IS NOT NULL) AS unlocked, ua.earned_at
     FROM achievements a
     LEFT JOIN user_achievements ua ON ua.ach_code=a.code AND ua.user_id=?",
    [$id]
);

$unread = (int)DB::val("SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0", [$id]);

$referralsTotal = 0;
$referralsQualified = 0;
$referralsEarned = 0;
try {
    $referralsTotal     = (int)DB::val('SELECT COUNT(*) FROM referrals WHERE inviter_id=?', [$id]);
    $referralsQualified = (int)DB::val("SELECT COUNT(*) FROM referrals WHERE inviter_id=? AND status='rewarded'", [$id]);
    $referralsEarned    = (int)DB::val("SELECT COALESCE(SUM(reward_amount),0) FROM referrals WHERE inviter_id=? AND status='rewarded'", [$id]);
} catch (Throwable $e) {
    $referralsTotal = (int)DB::val('SELECT COUNT(*) FROM users WHERE referred_by=?', [$id]);
}

ok([
    'id'                   => $id,
    'name'                 => $user['name'],
    'phone'                => $user['phone'],
    'avatar_url'           => $user['avatar_url'],
    'bio'                  => $user['bio'],
    'level'                => $user['level'],
    'reputation'           => (int)$user['reputation'],
    'balance'              => (int)$user['balance'],
    'locked'               => (int)$user['locked'],
    'pending'              => (int)$user['pending'],
    'is_admin'             => (bool)$user['is_admin'] || !empty($user['admin_role']),
    'admin_role'           => $user['admin_role'] ?? ($user['is_admin'] ? 'super_admin' : null),
    'permissions'          => Security::getUserPermissions($user),
    'is_vip'               => (bool)$user['is_vip'],
    'vip_plan'             => $user['vip_plan'] ?? null,
    'vip_until'            => $user['vip_until'],
    'tfa_enabled'          => (bool)$user['tfa_enabled'],
    'referral_code'        => $user['referral_code'],
    'sheba'                => $user['sheba'],
    'bank_name'            => $user['bank_name'],
    'account_owner'        => $user['account_owner'] ?? $user['name'],
    'notif_operational'    => (bool)($user['notif_operational'] ?? 1),
    'notif_promotional'    => (bool)($user['notif_promotional'] ?? 1),
    'privacy_hide_stats'   => (bool)($user['privacy_hide_stats'] ?? 0),
    'created_at'           => $user['created_at'],
    'ads_count'            => $adsCount,
    'tasks_done'           => $tasksDone,
    'tasks_active'         => $tasksActive,
    'pending_review_count' => $pendingReviewCount,
    'total_earned'         => $totalEarned,
    'today_earned'         => $todayEarned,
    'referrals_total'      => $referralsTotal,
    'referrals_qualified'  => $referralsQualified,
    'referrals_earned'     => $referralsEarned,
    'achievements'         => $achs,
    'unread'               => $unread,
]);
