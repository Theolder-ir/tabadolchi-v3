<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('users.view');
$userId = (int)($_GET['userId'] ?? $_GET['id'] ?? 0);

$u = DB::row(
    'SELECT id, name, phone, avatar_url, bio, level, reputation, balance, locked, pending,
            is_admin, admin_role, is_vip, vip_plan, vip_until, tfa_enabled, status,
            restriction_until, admin_internal_note, suspicious_score, referral_code, referred_by,
            sheba, bank_name, account_owner, last_login_at, created_at, updated_at
     FROM users WHERE id=? LIMIT 1',
    [$userId]
);
if (!$u) fail('کاربر یافت نشد', 404);

$u['admin_role'] = Security::roleOf($u) ?: null;
$u = admMaskRow($admin, $u);
if (!admCan($admin, 'finance.view') && !admCan($admin, 'withdrawals.view')) {
    $u['sheba'] = admMaskSheba($u['sheba']);
}

$can = [
    'edit'           => admCan($admin, 'users.edit'),
    'block'          => admCan($admin, 'users.block'),
    'balance_adjust' => admCan($admin, 'users.balance_adjust'),
    'sessions'       => admCan($admin, 'users.sessions'),
    'view_phone'     => admCan($admin, 'users.view_phone'),
    'admins_manage'  => admCan($admin, 'admins.manage'),
    'finance'        => admCan($admin, 'finance.view'),
    'audit'          => admCan($admin, 'audit.view'),
    'is_self'        => (int)$admin['id'] === $userId,
    'is_super_admin' => Security::isSuperAdmin($admin),
];

$stats = [
    'ads_total'    => (int)DB::val('SELECT COUNT(*) FROM ads WHERE owner_id=?', [$userId]),
    'tasks_total'  => (int)DB::val('SELECT COUNT(*) FROM tasks WHERE doer_id=?', [$userId]),
    'tasks_done'   => (int)DB::val("SELECT COUNT(*) FROM tasks WHERE doer_id=? AND status='done'", [$userId]),
    'earned_total' => (int)DB::val("SELECT COALESCE(SUM(reward_paid),0) FROM tasks WHERE doer_id=? AND status='done'", [$userId]),
    'referrals'    => (int)DB::val('SELECT COUNT(*) FROM users WHERE referred_by=?', [$userId]),
    'tickets'      => (int)DB::val('SELECT COUNT(*) FROM tickets WHERE user_id=?', [$userId]),
];

$ads   = DB::rows('SELECT id, title, category, status, need, done, reward_amount, budget_locked, created_at FROM ads WHERE owner_id=? ORDER BY id DESC LIMIT 20', [$userId]);
$tasks = DB::rows('SELECT t.id, t.ad_id, t.status, t.reward_paid, t.created_at, a.title ad_title FROM tasks t JOIN ads a ON a.id=t.ad_id WHERE t.doer_id=? ORDER BY t.id DESC LIMIT 20', [$userId]);

$transactions = $can['finance']
    ? DB::rows('SELECT id, type, amount, balance_after, status, description, created_at FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 30', [$userId])
    : null;
$withdrawals = admCan($admin, 'withdrawals.view')
    ? DB::rows('SELECT id, amount, status, tracking_ref, created_at, paid_at FROM withdrawals WHERE user_id=? ORDER BY id DESC LIMIT 20', [$userId])
    : null;

$sessions = null;
if ($can['sessions']) {
    try {
        $sessions = DB::rows(
            'SELECT id, device_label, ip_address, user_agent, last_active_at, expires_at, revoked_at, created_at
             FROM user_sessions WHERE user_id=? ORDER BY id DESC LIMIT 15',
            [$userId]
        );
        foreach ($sessions as &$s) {
            $s['active'] = empty($s['revoked_at']) && strtotime($s['expires_at']) > time();
        }
        unset($s);
    } catch (Throwable $e) { $sessions = []; }
}

$audit = null;
if ($can['audit']) {
    $audit = DB::rows(
        "SELECT l.id, l.action, l.actor_id, l.target_type, l.target_id, l.details_json, l.reason, l.ip_address, l.created_at, a.name actor_name
         FROM audit_logs l LEFT JOIN users a ON a.id=l.actor_id
         WHERE (l.target_type='user' AND l.target_id=?) OR l.actor_id=?
         ORDER BY l.id DESC LIMIT 30",
        [(string)$userId, $userId]
    );
}

ok([
    'user'         => $u,
    'wallet'       => ['balance' => (int)$u['balance'], 'locked' => (int)$u['locked'], 'pending' => (int)$u['pending']],
    'stats'        => $stats,
    'ads'          => $ads,
    'tasks'        => $tasks,
    'transactions' => $transactions,
    'withdrawals'  => $withdrawals,
    'sessions'     => $sessions,
    'audit'        => $audit,
    'can'          => $can,
]);
