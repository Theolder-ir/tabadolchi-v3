<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user    = requireAuth();
$notifId = (int)(input('id') ?? $_GET['id'] ?? 0);

if ($notifId > 0) {
    DB::run('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [$notifId, $user['id']]);
} else {
    DB::run('UPDATE notifications SET is_read=1 WHERE user_id=?', [$user['id']]);
}

$unread = (int)DB::val('SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0', [$user['id']]);
ok(['unread' => $unread]);
