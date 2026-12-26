<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('finance.export');
$type  = trim((string)($_GET['type'] ?? ''));
$status = trim((string)($_GET['status'] ?? ''));
$from  = admValidDate($_GET['from'] ?? null);
$to    = admValidDate($_GET['to'] ?? null);
$limit = 20000;

$dateWhere = function (string $col, array &$params) use ($from, $to): string {
    $w = '';
    if ($from) { $w .= " AND $col >= ?"; $params[] = $from . ' 00:00:00'; }
    if ($to)   { $w .= " AND $col <= ?"; $params[] = $to . ' 23:59:59'; }
    return $w;
};

if ($type === 'users') {
    admDemand($admin, 'users.view');
    $params = [];
    $where = '1=1' . $dateWhere('created_at', $params);
    if (in_array($status, ['active', 'blocked', 'pending', 'restricted'], true)) { $where .= ' AND status=?'; $params[] = $status; }
    $rows = DB::rows("SELECT id, name, phone, level, reputation, status, is_vip, vip_plan, balance, locked, pending, admin_role, created_at, last_login_at FROM users WHERE $where ORDER BY id ASC LIMIT $limit", $params);
    $rows = Security::maskPhones($admin, $rows);
    Security::audit((int)$admin['id'], 'export.users_csv', 'users', null, ['rows' => count($rows), 'from' => $from, 'to' => $to, 'status' => $status]);
    admSendCsv('tabadolchi-users', ['ID', 'Name', 'Phone', 'Level', 'Reputation', 'Status', 'VIP', 'VIP Plan', 'Balance', 'Locked', 'Pending', 'Admin Role', 'Created At', 'Last Login'],
        array_map(fn($r) => array_values($r), $rows));
}

if ($type === 'transactions') {
    admDemand($admin, 'finance.view');
    $params = [];
    $where = '1=1' . $dateWhere('tx.created_at', $params);
    if (in_array($status, ['pending', 'done', 'failed', 'reversed'], true)) { $where .= ' AND tx.status=?'; $params[] = $status; }
    $txType = trim((string)($_GET['tx_type'] ?? ''));
    if ($txType !== '' && preg_match('/^[a-z_]+$/', $txType)) { $where .= ' AND tx.type=?'; $params[] = $txType; }
    $rows = DB::rows("SELECT tx.id, tx.user_id, u.name, u.phone, tx.type, tx.amount, tx.fee_amount, tx.balance_before, tx.balance_after, tx.ref_id, tx.status, tx.description, tx.created_at
                      FROM transactions tx JOIN users u ON u.id=tx.user_id WHERE $where ORDER BY tx.id ASC LIMIT $limit", $params);
    $rows = Security::maskPhones($admin, $rows);
    Security::audit((int)$admin['id'], 'export.transactions_csv', 'transactions', null, ['rows' => count($rows), 'from' => $from, 'to' => $to, 'status' => $status]);
    admSendCsv('tabadolchi-transactions', ['ID', 'User ID', 'Name', 'Phone', 'Type', 'Amount', 'Fee', 'Balance Before', 'Balance After', 'Ref', 'Status', 'Description', 'Created At'],
        array_map(fn($r) => array_values($r), $rows));
}

if ($type === 'withdrawals') {
    admDemand($admin, 'withdrawals.view');
    $params = [];
    $where = '1=1' . $dateWhere('w.created_at', $params);
    if (in_array($status, ['wait', 'paid', 'rejected'], true)) { $where .= ' AND w.status=?'; $params[] = $status; }
    $rows = DB::rows("SELECT w.id, w.user_id, u.name, u.phone, w.amount, w.fee_amount, w.net_amount, w.sheba, w.bank_name, w.owner_name, w.status, w.tracking_ref, w.created_at, w.paid_at
                      FROM withdrawals w JOIN users u ON u.id=w.user_id WHERE $where ORDER BY w.id ASC LIMIT $limit", $params);
    $rows = Security::maskPhones($admin, $rows);
    Security::audit((int)$admin['id'], 'export.withdrawals_csv', 'withdrawals', null, ['rows' => count($rows), 'from' => $from, 'to' => $to, 'status' => $status]);
    admSendCsv('tabadolchi-withdrawals', ['ID', 'User ID', 'Name', 'Phone', 'Amount', 'Fee', 'Net', 'Sheba', 'Bank', 'Account Owner', 'Status', 'Tracking Ref', 'Created At', 'Paid At'],
        array_map(fn($r) => array_values($r), $rows));
}

fail('نوع خروجی نامعتبر است (users | transactions | withdrawals)');
