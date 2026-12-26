<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin = requireAdmin('notifications.send');

$title    = mb_substr(trim((string)input('title', '')), 0, 150);
$body     = mb_substr(trim((string)input('body', '')), 0, 400);
$segment  = trim((string)input('segment', 'all_active'));
$category = trim((string)input('category', 'promotional'));

if ($title === '') fail('عنوان اعلان الزامی است');
if (!in_array($category, ['operational', 'promotional', 'system'], true)) {
    $category = 'promotional';
}

$where  = "status='active'";
$params = [];

if ($category === 'promotional') {
    $where .= ' AND notif_promotional=1';
}
if ($segment === 'vip') {
    $where .= ' AND is_vip=1';
} elseif (in_array($segment, ['Bronze', 'Silver', 'Gold', 'Diamond'], true)) {
    $where .= ' AND level=?';
    $params[] = $segment;
}

$users = DB::rows("SELECT id FROM users WHERE $where", $params);
$count = 0;
foreach ($users as $u) {
    notify((int)$u['id'], 'info', $title, $body, $category);
    $count++;
}

try {
    DB::run(
        "INSERT INTO notification_campaigns (admin_id, title, body, target_segment, category, sent_count, status, created_at)
         VALUES (?,?,?,?,?,?,'completed',?)",
        [$admin['id'], $title, $body, $segment, $category, $count, date('Y-m-d H:i:s')]
    );
} catch (Throwable $e) {}

Security::audit((int)$admin['id'], 'notification.mass_send', 'campaign', $segment, ['sent_to' => $count, 'title' => $title]);
ok(['sent_to' => $count]);
