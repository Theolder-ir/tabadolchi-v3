<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$id   = (int)$user['id'];

$rewardPerInvite = (int)getSetting('referral_reward', 5000);
$rows = DB::rows(
    "SELECT r.id, r.status, r.reward_amount, r.qualified_at, r.created_at,
            u.name invited_name, CONCAT(SUBSTRING(u.phone,1,4),'***',SUBSTRING(u.phone,8,4)) AS masked_phone,
            u.level invited_level
     FROM referrals r
     JOIN users u ON u.id = r.invited_id
     WHERE r.inviter_id = ?
     ORDER BY r.created_at DESC
     LIMIT 100",
    [$id]
);

$totalInvited   = count($rows);
$qualifiedCount = 0;
$totalEarned    = 0;
foreach ($rows as $r) {
    if ($r['status'] === 'rewarded') {
        $qualifiedCount++;
        $totalEarned += (int)$r['reward_amount'];
    }
}

ok([
    'referral_code'     => $user['referral_code'],
    'reward_per_invite' => $rewardPerInvite,
    'total_invited'     => $totalInvited,
    'qualified_count'   => $qualifiedCount,
    'total_earned'      => $totalEarned,
    'invited_users'     => $rows,
]);
