<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('finance.view');
$type   = trim($_GET['type'] ?? '');
$status = trim($_GET['status'] ?? '');
$q      = trim($_GET['q'] ?? '');
$export = (bool)($_GET['export_csv'] ?? false);
$page   = max(1, (int)($_GET['page'] ?? 1));

$where  = '1=1';
$params = [];

if ($type !== '' && $type !== 'all') {
    $where .= ' AND tx.type=?';
    $params[] = $type;
}
if ($status !== '' && $status !== 'all') {
    $where .= ' AND tx.status=?';
    $params[] = $status;
}
if ($q !== '') {
    [$pc, $pv] = admPhoneSearch($admin, 'u.phone', $q);
    $where .= " AND (tx.description LIKE ? OR tx.ref_id LIKE ? OR $pc OR u.name LIKE ?)";
    $params[] = "%$q%";
    $params[] = "%$q%";
    $params[] = $pv;
    $params[] = "%$q%";
}

if ($export) {
    admDemand($admin, 'finance.export');
    Security::audit((int)$admin['id'], 'finance.export_csv', 'transactions', null, ['filter_type' => $type]);
    $rows = DB::rows(
        "SELECT tx.*, u.name user_name, u.phone user_phone
         FROM transactions tx
         JOIN users u ON u.id = tx.user_id
         WHERE $where
         ORDER BY tx.id DESC
         LIMIT 5000",
        $params
    );
    $rows = Security::maskPhones($admin, $rows, ['user_phone']);
    admSendCsv('tabadolchi-ledger', ['ID', 'User ID', 'User Name', 'Phone', 'Type', 'Amount (Toman)', 'Fee', 'Balance After', 'Ref ID', 'Status', 'Description', 'Created At'],
        array_map(fn($r) => [
            $r['id'], $r['user_id'], $r['user_name'], $r['user_phone'], $r['type'],
            $r['amount'], $r['fee_amount'] ?? 0, $r['balance_after'], $r['ref_id'],
            $r['status'], $r['description'], $r['created_at']
        ], $rows));
}

$summary = [
    'total_deposits'    => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type='charge' AND status='done'"),
    'total_withdrawals' => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='paid'"),
    'pending_payouts'   => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='wait'"),
    'locked_escrow'     => (int)DB::val('SELECT COALESCE(SUM(locked),0) FROM users'),
    'user_wallets_sum'  => (int)DB::val('SELECT COALESCE(SUM(balance),0) FROM users'),
];

$res = paginate(
    "SELECT COUNT(*) FROM transactions tx JOIN users u ON u.id=tx.user_id WHERE $where",
    "SELECT tx.*, u.name user_name, u.phone user_phone
     FROM transactions tx
     JOIN users u ON u.id = tx.user_id
     WHERE $where
     ORDER BY tx.created_at DESC, tx.id DESC",
    $params,
    $page,
    30
);

$res['data'] = Security::maskPhones($admin, $res['data'], ['user_phone']);
ok(array_merge($res, ['summary' => $summary, 'can' => ['export' => admCan($admin, 'finance.export')]]));
