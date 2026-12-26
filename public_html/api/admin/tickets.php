<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('tickets.view');
$status = trim($_GET['status'] ?? '');
$cat    = trim($_GET['category'] ?? '');
$assign = trim($_GET['assigned'] ?? '');
$q      = trim($_GET['q'] ?? '');
$page   = max(1, (int)($_GET['page'] ?? 1));
$where  = '1=1';
$params = [];

if ($status !== '' && $status !== 'all') {
    $where .= ' AND t.status=?';
    $params[] = $status;
}
if ($cat !== '' && $cat !== 'all') {
    $where .= ' AND t.category=?';
    $params[] = $cat;
}
if ($assign === 'me') {
    $where .= ' AND t.assigned_admin_id=?';
    $params[] = (int)$admin['id'];
} elseif ($assign === 'unassigned') {
    $where .= ' AND t.assigned_admin_id IS NULL';
} elseif (ctype_digit($assign)) {
    $where .= ' AND t.assigned_admin_id=?';
    $params[] = (int)$assign;
}
if ($q !== '') {
    [$pc, $pv] = admPhoneSearch($admin, 'u.phone', $q);
    $where .= " AND (t.subject LIKE ? OR u.name LIKE ? OR $pc OR t.id = ?)";
    $params[] = "%$q%";
    $params[] = "%$q%";
    $params[] = $pv;
    $params[] = ctype_digit($q) ? (int)$q : 0;
}

$res = paginate(
    "SELECT COUNT(*) FROM tickets t JOIN users u ON u.id = t.user_id WHERE $where",
    "SELECT t.*, u.name user_name, u.phone user_phone, aa.name assigned_admin_name,
       (SELECT body FROM ticket_messages WHERE ticket_id=t.id ORDER BY created_at DESC, id DESC LIMIT 1) AS last_msg
     FROM tickets t
     JOIN users u ON u.id = t.user_id
     LEFT JOIN users aa ON aa.id = t.assigned_admin_id
     WHERE $where
     ORDER BY (t.status='open') DESC, t.updated_at DESC, t.id DESC",
    $params,
    $page,
    30
);
$res['data'] = Security::maskPhones($admin, $res['data'], ['user_phone']);

// فهرست مدیرانی که می‌توانند تیکت دریافت کنند (برای ارجاع)
$assignees = [];
if (admCan($admin, 'tickets.assign')) {
    $cands = DB::rows("SELECT id, name, is_admin, admin_role FROM users WHERE status='active' AND (is_admin=1 OR (admin_role IS NOT NULL AND admin_role<>'')) ORDER BY name ASC");
    foreach ($cands as $c) {
        if (Security::hasPermission($c, 'tickets.view')) $assignees[] = ['id' => (int)$c['id'], 'name' => $c['name'], 'role' => Security::roleOf($c)];
    }
}
$res['assignees'] = $assignees;
$res['can'] = ['reply' => admCan($admin, 'tickets.reply'), 'assign' => admCan($admin, 'tickets.assign')];
ok($res);
