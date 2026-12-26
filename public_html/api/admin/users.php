<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('users.view');
$userId = (int)($_GET['id'] ?? 0);

// سازگاری با نسخه قبل: ?id= → جزئیات کامل کاربر
if ($userId > 0) {
    $_GET['userId'] = $userId;
    require __DIR__ . '/user_detail.php';
    exit;
}

$q      = trim($_GET['q'] ?? '');
$status = trim($_GET['status'] ?? '');
$level  = trim($_GET['level'] ?? '');
$role   = trim($_GET['role'] ?? '');
$page   = max(1, (int)($_GET['page'] ?? 1));

$where  = '1=1';
$params = [];

if ($q !== '') {
    // بدون مجوز مشاهده شماره، جستجوی شماره فقط به‌صورت تطابق کامل (جلوگیری از کشف شماره)
    $phoneCond = admCan($admin, 'users.view_phone') ? 'phone LIKE ?' : 'phone = ?';
    $where .= " AND ($phoneCond OR name LIKE ? OR referral_code LIKE ? OR id = ?)";
    $params[] = admCan($admin, 'users.view_phone') ? "%$q%" : $q;
    $params[] = "%$q%";
    $params[] = "%$q%";
    $params[] = ctype_digit($q) ? (int)$q : 0;
}
if ($status !== '' && $status !== 'all') {
    $where .= ' AND status=?';
    $params[] = $status;
}
if ($level !== '' && $level !== 'all') {
    $where .= ' AND level=?';
    $params[] = $level;
}
if ($role === 'admin') {
    $where .= ' AND (is_admin=1 OR admin_role IS NOT NULL)';
} elseif ($role === 'vip') {
    $where .= ' AND is_vip=1';
} elseif ($role !== '' && $role !== 'all' && preg_match('/^[a-z0-9_]+$/', $role)) {
    $where .= ' AND admin_role=?';
    $params[] = $role;
}
$sortMap = ['new' => 'created_at DESC', 'old' => 'created_at ASC', 'balance' => 'balance DESC', 'rep' => 'reputation DESC', 'login' => 'last_login_at DESC'];
$order = $sortMap[$_GET['sort'] ?? 'new'] ?? 'created_at DESC';
$limit = max(5, min(100, (int)($_GET['limit'] ?? 20)));

$result = paginate(
    "SELECT COUNT(*) FROM users WHERE $where",
    "SELECT id, name, phone, level, reputation, status, is_admin, admin_role, is_vip, vip_plan, vip_until,
            balance, pending, locked, suspicious_score, admin_internal_note, last_login_at, created_at
     FROM users
     WHERE $where
     ORDER BY $order, id DESC",
    $params,
    $page,
    $limit
);
foreach ($result['data'] as &$r) { $r['admin_role'] = Security::roleOf($r) ?: null; }
unset($r);
$result['data'] = Security::maskPhones($admin, $result['data']);
ok($result);
