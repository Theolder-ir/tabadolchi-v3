<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (method() === 'POST') {
    $admin  = requireAdmin('abuse.manage');
    $repId  = (int)(input('id') ?? $_GET['id'] ?? 0);
    $status = trim((string)input('status', 'reviewed'));
    $note   = mb_substr(trim((string)input('admin_note', '')), 0, 300);

    if (!in_array($status, ['reviewed', 'dismissed', 'action_taken'], true)) {
        fail('وضعیت نامعتبر است');
    }
    if (!DB::val('SELECT id FROM abuse_reports WHERE id=?', [$repId])) fail('گزارش یافت نشد', 404);
    DB::run('UPDATE abuse_reports SET status=?, admin_id=?, admin_note=? WHERE id=?', [$status, $admin['id'], $note, $repId]);
    Security::audit((int)$admin['id'], 'abuse.resolve', 'abuse_report', $repId, ['status' => $status], $note);
    ok(['status' => $status]);
}

$admin  = admRequireAny(['abuse.manage', 'reports.view']);
$canAbuse = admCan($admin, 'abuse.manage');
$canStats = admCan($admin, 'reports.view');
$status = trim($_GET['status'] ?? '');
$where  = '1=1';
$params = [];
if ($status !== '' && $status !== 'all') {
    $where .= ' AND r.status=?';
    $params[] = $status;
}

$reports = !$canAbuse ? [] : DB::rows(
    "SELECT r.*, u.name reporter_name, u.phone reporter_phone
     FROM abuse_reports r
     JOIN users u ON u.id = r.reporter_id
     WHERE $where
     ORDER BY (r.status='pending') DESC, r.created_at DESC
     LIMIT 100",
    $params
);

// شاخص‌های تحلیلی واقعی پلتفرم
$categoryBreakdown = !$canStats ? [] : DB::rows(
    'SELECT category, COUNT(*) AS ads_count, COALESCE(SUM(need),0) AS total_need, COALESCE(SUM(done),0) AS total_done
     FROM ads GROUP BY category ORDER BY ads_count DESC'
);

$levelBreakdown = !$canStats ? [] : DB::rows(
    'SELECT level, COUNT(*) AS users_count, COALESCE(SUM(balance),0) AS total_balance
     FROM users GROUP BY level'
);

ok([
    'abuse_reports'      => Security::maskPhones($admin, $reports, ['reporter_phone']),
    'can'                => ['abuse' => $canAbuse, 'stats' => $canStats],
    'category_breakdown' => $categoryBreakdown,
    'level_breakdown'    => $levelBreakdown,
]);
