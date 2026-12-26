<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();
$adId = (int)($_GET['adId'] ?? input('ad_id') ?? 0);
if ($adId <= 0) fail('شناسه آگهی نامعتبر است');

$exists = DB::val('SELECT id FROM ad_bookmarks WHERE user_id=? AND ad_id=? LIMIT 1', [$user['id'], $adId]);
if ($exists) {
    DB::run('DELETE FROM ad_bookmarks WHERE id=?', [$exists]);
    ok(['bookmarked' => false]);
} else {
    DB::run('INSERT INTO ad_bookmarks (user_id, ad_id, created_at) VALUES (?,?,?)', [$user['id'], $adId, date('Y-m-d H:i:s')]);
    ok(['bookmarked' => true]);
}
