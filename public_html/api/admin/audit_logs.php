<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('audit.view');
$q      = trim((string)($_GET['q'] ?? ''));
$action = trim((string)($_GET['action'] ?? ''));
$actor  = trim((string)($_GET['actor'] ?? ''));
$ttype  = trim((string)($_GET['target_type'] ?? ''));
$tid    = trim((string)($_GET['target_id'] ?? ''));
$from   = admValidDate($_GET['from'] ?? null);
$to     = admValidDate($_GET['to'] ?? null);
$page   = max(1, (int)($_GET['page'] ?? 1));

$where  = '1=1';
$params = [];

if ($action !== '' && $action !== 'all') {
    $where .= ' AND l.action LIKE ?';
    $params[] = str_replace(['%', '_'], ['\%', '\_'], $action) . '%';
}
if ($actor !== '' && $actor !== 'all') {
    if (ctype_digit($actor)) {
        $where .= ' AND l.actor_id=?';
        $params[] = (int)$actor;
    } else {
        [$pc, $pv] = admPhoneSearch($admin, 'u.phone', $actor);
        $where .= " AND (u.name LIKE ? OR $pc)";
        $params[] = "%$actor%";
        $params[] = $pv;
    }
}
if ($ttype !== '' && preg_match('/^[a-z_]+$/', $ttype)) {
    $where .= ' AND l.target_type=?';
    $params[] = $ttype;
}
if ($tid !== '') {
    $where .= ' AND l.target_id=?';
    $params[] = mb_substr($tid, 0, 60);
}
if ($from) { $where .= ' AND l.created_at >= ?'; $params[] = $from . ' 00:00:00'; }
if ($to)   { $where .= ' AND l.created_at <= ?'; $params[] = $to . ' 23:59:59'; }
if ($q !== '') {
    $where .= ' AND (l.action LIKE ? OR l.reason LIKE ? OR u.name LIKE ? OR l.ip_address LIKE ? OR l.target_id = ?)';
    array_push($params, "%$q%", "%$q%", "%$q%", "%$q%", $q);
}

$res = paginate(
    "SELECT COUNT(*) FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id WHERE $where",
    "SELECT l.*, u.name actor_name, u.phone actor_phone, u.admin_role actor_role
     FROM audit_logs l
     LEFT JOIN users u ON u.id = l.actor_id
     WHERE $where
     ORDER BY l.created_at DESC, l.id DESC",
    $params,
    $page,
    max(10, min(100, (int)($_GET['limit'] ?? 30)))
);
$res['data'] = Security::maskPhones($admin, $res['data'], ['actor_phone']);

// فیلترهای کمکی برای رابط کاربری
$res['facets'] = [
    'actions' => array_column(DB::rows("SELECT SUBSTRING_INDEX(action, '.', 1) grp, COUNT(*) c FROM audit_logs GROUP BY grp ORDER BY c DESC LIMIT 40"), 'c', 'grp'),
    'actors'  => DB::rows("SELECT DISTINCT u.id, u.name FROM audit_logs l JOIN users u ON u.id=l.actor_id WHERE u.is_admin=1 OR u.admin_role IS NOT NULL ORDER BY u.name LIMIT 100"),
    'target_types' => array_column(DB::rows('SELECT DISTINCT target_type FROM audit_logs ORDER BY target_type LIMIT 50'), 'target_type'),
];
ok($res);
