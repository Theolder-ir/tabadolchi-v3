<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();
$url  = saveUploadedImage('avatar', 'avatar_' . $user['id'], 256);
if (!$url) fail('فایل تصویر ارسال نشد');

DB::run('UPDATE users SET avatar_url=? WHERE id=?', [$url, $user['id']]);
Security::audit((int)$user['id'], 'user.avatar_update', 'user', $user['id']);
ok(['avatar_url' => $url]);
