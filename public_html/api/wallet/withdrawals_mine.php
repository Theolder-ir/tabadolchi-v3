<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows('SELECT * FROM withdrawals WHERE user_id=? ORDER BY created_at DESC LIMIT 50', [$user['id']]);
ok(['data' => $data]);
