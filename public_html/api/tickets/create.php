<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user     = requireAuth();
$subject  = mb_substr(trim((string)input('subject', '')), 0, 200);
$body     = mb_substr(trim((string)input('body', '')), 0, 2000);
$category = trim((string)input('category', 'other'));
$priority = trim((string)input('priority', 'normal'));

if (mb_strlen($subject) < 3 || mb_strlen($body) < 5) {
    fail('موضوع و متن پیام تیکت الزامی است');
}
if (!in_array($category, ['finance', 'task', 'ad', 'account', 'technical', 'other'], true)) {
    $category = 'other';
}
if (!in_array($priority, ['low', 'normal', 'high', 'urgent'], true)) {
    $priority = 'normal';
}

$now = date('Y-m-d H:i:s');
DB::run(
    "INSERT INTO tickets (user_id, category, priority, subject, status, created_at, updated_at) VALUES (?,?,?,?,'open',?,?)",
    [$user['id'], $category, $priority, $subject, $now, $now]
);
$tid = (int)DB::lastId();
DB::run(
    'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_admin, created_at) VALUES (?,?,?,0,?)',
    [$tid, $user['id'], $body, $now]
);
ok(['ticket_id' => $tid], 201);
