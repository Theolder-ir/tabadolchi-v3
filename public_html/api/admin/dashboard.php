<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('dashboard.view');
$range = trim($_GET['range'] ?? '30d');
$days  = $range === '7d' ? 7 : ($range === '90d' ? 90 : 30);
$since = date('Y-m-d 00:00:00', time() - ($days * 86400));
$today = date('Y-m-d 00:00:00');

$stats = [
    // Users
    'users_total'         => (int)DB::val('SELECT COUNT(*) FROM users'),
    'users_active'        => (int)DB::val("SELECT COUNT(*) FROM users WHERE status='active'"),
    'users_blocked'       => (int)DB::val("SELECT COUNT(*) FROM users WHERE status='blocked'"),
    'users_vip'           => (int)DB::val("SELECT COUNT(*) FROM users WHERE is_vip=1"),
    'users_new_period'    => (int)DB::val('SELECT COUNT(*) FROM users WHERE created_at >= ?', [$since]),

    // Ads & Tasks
    'ads_total'           => (int)DB::val('SELECT COUNT(*) FROM ads'),
    'pending_ads'         => (int)DB::val("SELECT COUNT(*) FROM ads WHERE status='pending'"),
    'active_ads'          => (int)DB::val("SELECT COUNT(*) FROM ads WHERE status='approved'"),
    'completed_ads'       => (int)DB::val("SELECT COUNT(*) FROM ads WHERE status='completed'"),
    'tasks_total'         => (int)DB::val('SELECT COUNT(*) FROM tasks'),
    'tasks_waiting'       => (int)DB::val("SELECT COUNT(*) FROM tasks WHERE status='wait'"),
    'tasks_done'          => (int)DB::val("SELECT COUNT(*) FROM tasks WHERE status='done'"),

    // Support & Moderation
    'open_disputes'       => (int)DB::val("SELECT COUNT(*) FROM disputes WHERE status='open'"),
    'open_tickets'        => (int)DB::val("SELECT COUNT(*) FROM tickets WHERE status='open'"),
    'pending_reports'     => (int)DB::val("SELECT COUNT(*) FROM abuse_reports WHERE status='pending'"),

    // Financial & Obligations
    'pending_withdrawals' => (int)DB::val("SELECT COUNT(*) FROM withdrawals WHERE status='wait'"),
    'pending_withdraw_amt'=> (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='wait'"),
    'paid_withdraw_amt'   => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='paid'"),
    'total_user_balances' => (int)DB::val('SELECT COALESCE(SUM(balance),0) FROM users'),
    'total_locked_escrow' => (int)DB::val('SELECT COALESCE(SUM(locked),0) FROM users'),
    'charges_today'       => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='charge' AND status='done' AND created_at >= ?", [$today]),
    'charges_period'      => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='charge' AND status='done' AND created_at >= ?", [$since]),
    'rewards_paid_total'  => (int)DB::val("SELECT COALESCE(SUM(reward_paid),0) FROM tasks WHERE status='done'"),

    // Platform Net Revenue by Source
    'rev_ad_fees'         => (int)DB::val("SELECT COALESCE(SUM(fee_paid),0) FROM ads WHERE status IN ('approved','paused','completed')"),
    'rev_promotions'      => (int)DB::val("SELECT COALESCE(SUM(promote_paid),0) FROM ads WHERE status IN ('approved','paused','completed')"),
    'rev_commissions'     => (int)DB::val("SELECT COALESCE(SUM(commission_fee),0) FROM tasks WHERE status='done'"),
    'rev_vip'             => (int)DB::val("SELECT COALESCE(SUM(ABS(amount)),0) FROM transactions WHERE type='vip_purchase' AND status='done'"),
];

$stats['platform_net_revenue'] = $stats['rev_ad_fees'] + $stats['rev_promotions'] + $stats['rev_commissions'] + $stats['rev_vip'];
// For backward compatibility with v1 frontend keys
$stats['users']         = $stats['users_total'];
$stats['revenue_today'] = $stats['charges_today'];
$stats['revenue_month'] = $stats['charges_period'];

// سری زمانی روزانه برای نمودارها (به طول بازه انتخابی، با کوئری‌های گروه‌بندی‌شده)
$seriesDays  = $days;
$seriesStart = date('Y-m-d 00:00:00', time() - (($seriesDays - 1) * 86400));
$byDay = function (string $sql) use ($seriesStart): array {
    return array_column(DB::rows($sql, [$seriesStart]), 'v', 'd');
};
$uSeries = $byDay('SELECT DATE(created_at) d, COUNT(*) v FROM users WHERE created_at >= ? GROUP BY DATE(created_at)');
$tSeries = $byDay("SELECT DATE(updated_at) d, COUNT(*) v FROM tasks WHERE status='done' AND updated_at >= ? GROUP BY DATE(updated_at)");
$cSeries = $byDay("SELECT DATE(created_at) d, COALESCE(SUM(amount),0) v FROM transactions WHERE type='charge' AND status='done' AND created_at >= ? GROUP BY DATE(created_at)");
$aSeries = $byDay('SELECT DATE(created_at) d, COUNT(*) v FROM ads WHERE created_at >= ? GROUP BY DATE(created_at)');
$chartSeries = [];
for ($i = $seriesDays - 1; $i >= 0; $i--) {
    $ts  = time() - ($i * 86400);
    $day = date('Y-m-d', $ts);
    $chartSeries[] = [
        'date'       => $day,
        'label'      => date('m/d', $ts),
        'new_users'  => (int)($uSeries[$day] ?? 0),
        'tasks_done' => (int)($tSeries[$day] ?? 0),
        'new_ads'    => (int)($aSeries[$day] ?? 0),
        'deposits'   => (int)($cSeries[$day] ?? 0),
    ];
}

// پنهان‌سازی شاخص‌های مالی برای ادمین‌های بدون مجوز مالی
$canFinance = admCan($admin, 'finance.view');
if (!$canFinance) {
    foreach (['pending_withdraw_amt', 'paid_withdraw_amt', 'total_user_balances', 'total_locked_escrow', 'charges_today',
              'charges_period', 'rewards_paid_total', 'rev_ad_fees', 'rev_promotions', 'rev_commissions', 'rev_vip',
              'platform_net_revenue', 'revenue_today', 'revenue_month'] as $fk) {
        $stats[$fk] = null;
    }
    foreach ($chartSeries as &$cs) { $cs['deposits'] = null; }
    unset($cs);
}

$recentPendingAds = !admCan($admin, 'ads.view') ? [] : DB::rows(
    "SELECT a.*, u.name owner_name, u.phone owner_phone
     FROM ads a
     JOIN users u ON u.id = a.owner_id
     WHERE a.status = 'pending'
     ORDER BY a.created_at DESC
     LIMIT 6"
);
$recentPendingAds = Security::maskPhones($admin, $recentPendingAds, ['owner_phone']);

$recentAudit = [];
if (admCan($admin, 'audit.view')) try {
    $recentAudit = DB::rows(
        "SELECT l.*, u.name actor_name, u.phone actor_phone
         FROM audit_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         ORDER BY l.created_at DESC
         LIMIT 8"
    );
} catch (Throwable $e) {}

ok([
    'stats'              => $stats,
    'chart_series'       => $chartSeries,
    'recent_pending_ads' => $recentPendingAds,
    'recent_audit'       => Security::maskPhones($admin, $recentAudit, ['actor_phone']),
    'range_days'         => $days,
    'can'                => [
        'finance' => $canFinance, 'ads' => admCan($admin, 'ads.view'), 'ads_review' => admCan($admin, 'ads.review'),
        'audit' => admCan($admin, 'audit.view'),
    ],
]);
