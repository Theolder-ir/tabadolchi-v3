<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$m    = method();
$adId = (int)($_GET['adId'] ?? 0);
$op   = (string)($_GET['op'] ?? '');

/* ── سنجاق / فوری: POST /admin/ads/{id}/pin ── */
if ($op === 'pin') {
    if ($m !== 'POST') fail('متد نامعتبر', 405);
    $admin = requireAdmin('ads.pin');
    $ad = DB::row('SELECT id, owner_id, title, status FROM ads WHERE id=? LIMIT 1', [$adId]);
    if (!$ad) fail('آگهی یافت نشد', 404);
    $days = max(1, min(90, (int)input('days', 7)));
    $sets = [];
    $vals = [];
    $changes = [];
    foreach (['pinned' => ['is_pinned', 'pinned_until'], 'urgent' => ['is_urgent', 'urgent_until']] as $k => [$flag, $until]) {
        $v = input($k);
        if ($v === null) continue;
        $on = filter_var($v, FILTER_VALIDATE_BOOLEAN);
        $sets[] = "$flag=?";  $vals[] = $on ? 1 : 0;
        $sets[] = "$until=?"; $vals[] = $on ? date('Y-m-d H:i:s', time() + $days * 86400) : null;
        $changes[$k] = $on;
    }
    if (!$sets) fail('pinned یا urgent باید ارسال شود');
    $vals[] = $adId;
    DB::run('UPDATE ads SET ' . implode(', ', $sets) . ' WHERE id=?', $vals);
    Security::audit((int)$admin['id'], 'ad.promote_toggle', 'ad', $adId, $changes + ['days' => $days]);
    ok(['ad_id' => $adId] + $changes);
}

/* ── ویرایش محتوا: PATCH /admin/ads/{id} ── */
if ($m === 'PATCH') {
    $admin = requireAdmin('ads.edit');
    $ad = DB::row('SELECT * FROM ads WHERE id=? LIMIT 1', [$adId]);
    if (!$ad) fail('آگهی یافت نشد', 404);
    $sets = [];
    $vals = [];
    $changes = [];
    $t = input('title');
    if ($t !== null) {
        $t = mb_substr(trim(strip_tags((string)$t)), 0, 200);
        if (mb_strlen($t) < 3) fail('عنوان آگهی باید حداقل ۳ کاراکتر باشد');
        $sets[] = 'title=?'; $vals[] = $t; $changes['title'] = ['from' => $ad['title'], 'to' => $t];
    }
    $d = input('description');
    if ($d !== null) {
        $sets[] = 'description=?'; $vals[] = mb_substr(trim(strip_tags((string)$d)), 0, 3000); $changes['description'] = true;
    }
    $l = input('link');
    if ($l !== null) {
        $l = safeUrl((string)$l);
        if ($l === '') fail('لینک آگهی معتبر نیست');
        $sets[] = 'link=?'; $vals[] = $l; $changes['link'] = $l;
    }
    $n = input('admin_note');
    if ($n !== null) {
        $sets[] = 'admin_note=?'; $vals[] = mb_substr(trim((string)$n), 0, 400); $changes['admin_note'] = true;
    }
    if (!$sets) fail('هیچ تغییری ارسال نشد');
    $vals[] = $adId;
    DB::run('UPDATE ads SET ' . implode(', ', $sets) . ' WHERE id=?', $vals);
    Security::audit((int)$admin['id'], 'ad.edit', 'ad', $adId, $changes, mb_substr((string)input('reason', ''), 0, 300));
    ok(['ad_id' => $adId]);
}

/* ── حذف / لغو: DELETE /admin/ads/{id} ── */
if ($m === 'DELETE') {
    $admin = requireAdmin('ads.delete');
    $reason = mb_substr(trim((string)input('reason', '')), 0, 300);
    $ad = DB::row('SELECT * FROM ads WHERE id=? LIMIT 1', [$adId]);
    if (!$ad) fail('آگهی یافت نشد', 404);
    if ((int)$ad['budget_locked'] > 0) {
        fail('این آگهی بودجه قفل‌شده دارد؛ ابتدا آن را «رد» کنید تا بودجه به آگهی‌دهنده بازگردد', 409);
    }
    $active = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE ad_id=? AND status IN ('progress','wait','dispute')", [$adId]);
    if ($active > 0) fail('این آگهی ' . $active . ' تسک باز دارد و قابل حذف نیست', 409);
    $anyTasks = (int)DB::val('SELECT COUNT(*) FROM tasks WHERE ad_id=?', [$adId])
              + (int)DB::val("SELECT COUNT(*) FROM transactions WHERE reference_type='ad' AND reference_id=?", [$adId]);
    if ($anyTasks > 0) {
        // حفظ سوابق مالی و تسک‌ها: حذف نرم
        DB::run("UPDATE ads SET status='cancelled', is_pinned=0, is_urgent=0, admin_note=? WHERE id=?", [$reason ?: 'لغو توسط مدیریت', $adId]);
        Security::audit((int)$admin['id'], 'ad.cancel', 'ad', $adId, ['title' => $ad['title']], $reason);
        ok(['ad_id' => $adId, 'cancelled' => true]);
    }
    try {
        DB::run('DELETE FROM ad_bookmarks WHERE ad_id=?', [$adId]);
    } catch (Throwable $e) {}
    DB::run('DELETE FROM ads WHERE id=?', [$adId]);
    Security::audit((int)$admin['id'], 'ad.delete', 'ad', $adId, ['title' => $ad['title'], 'owner_id' => (int)$ad['owner_id']], $reason);
    ok(['ad_id' => $adId, 'deleted' => true]);
}

fail('متد نامعتبر', 405);
