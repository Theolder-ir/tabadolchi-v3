<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$m    = method();
$code = isset($_GET['code']) ? (string)$_GET['code'] : null;

$legacyPriceKey = ['basic' => 'vip_basic_price', 'pro' => 'vip_pro_price', 'biz' => 'vip_biz_price'];

function vipClean(bool $isCreate): array {
    $out = [];
    $num = function (string $k, int $min, int $max) use (&$out, $isCreate) {
        $v = input($k);
        if ($v === null) { if ($isCreate) fail("فیلد «$k» الزامی است"); return; }
        if (!is_numeric($v) || (int)$v < $min || (int)$v > $max) fail("مقدار «$k» باید بین $min و $max باشد");
        $out[$k] = (int)$v;
    };
    $t = input('title');
    if ($t !== null || $isCreate) {
        $t = mb_substr(trim(strip_tags((string)$t)), 0, 80);
        if ($t === '') fail('عنوان طرح الزامی است');
        $out['title'] = $t;
    }
    $num('price', 0, 100000000);
    $num('duration_days', 1, 3650);
    foreach (['fee_discount_pct' => [0, 100], 'commission_disc_pct' => [0, 100], 'daily_task_limit' => [1, 100000], 'sort_order' => [0, 1000]] as $k => [$a, $b]) {
        if (input($k) !== null) $num($k, $a, $b);
    }
    $f = input('features');
    if ($f !== null) {
        if (is_string($f)) $f = preg_split('/\r?\n/', $f);
        if (!is_array($f)) fail('ویژگی‌ها باید فهرست باشد');
        $f = array_values(array_filter(array_map(fn($x) => mb_substr(trim(strip_tags((string)$x)), 0, 120), $f), 'strlen'));
        if (count($f) > 12) fail('حداکثر ۱۲ ویژگی مجاز است');
        $out['features_json'] = json_encode($f, JSON_UNESCAPED_UNICODE);
    }
    if (input('is_active') !== null) $out['is_active'] = filter_var(input('is_active'), FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
    $bc = input('badge_color');
    if ($bc !== null) {
        $bc = trim((string)$bc);
        if ($bc !== '' && !preg_match('/^#[0-9a-fA-F]{3,8}$/', $bc)) fail('رنگ نشان نامعتبر است');
        $out['badge_color'] = $bc ?: null;
    }
    return $out;
}

function vipSyncLegacy(string $code, array $data, array $map, array $admin): void {
    if (!isset($map[$code], $data['price'])) return;
    DB::run('UPDATE settings SET `value`=?, version=version+1 WHERE `key`=?', [(string)$data['price'], $map[$code]]);
}

if ($m === 'GET') {
    $admin = admRequireAny(['vip.manage', 'settings.view']);
    $plans = DB::rows('SELECT * FROM vip_plans ORDER BY sort_order ASC, price ASC');
    $subs  = array_column(DB::rows("SELECT vip_plan, COUNT(*) c FROM users WHERE is_vip=1 AND (vip_until IS NULL OR vip_until > NOW()) GROUP BY vip_plan"), 'c', 'vip_plan');
    foreach ($plans as &$p) {
        $p['features'] = json_decode((string)$p['features_json'], true) ?: [];
        $p['active_subscribers'] = (int)($subs[$p['code']] ?? 0);
        $p['is_active'] = (int)$p['is_active'];
    }
    unset($p);
    ok(['data' => $plans, 'can_manage' => admCan($admin, 'vip.manage')]);
}

$admin = requireAdmin('vip.manage');

if ($m === 'POST' && $code === null) {
    $newCode = strtolower(trim((string)input('code', '')));
    if (!preg_match('/^[a-z0-9_-]{2,30}$/', $newCode)) fail('کد طرح باید ۲ تا ۳۰ کاراکتر لاتین کوچک، عدد، - یا _ باشد');
    if (DB::val('SELECT code FROM vip_plans WHERE code=?', [$newCode])) fail('طرحی با این کد وجود دارد', 409);
    $d = vipClean(true);
    $d += ['fee_discount_pct' => 50, 'commission_disc_pct' => 50, 'daily_task_limit' => 100, 'is_active' => 1];
    $d['code'] = $newCode;
    $cols = array_keys($d);
    DB::run('INSERT INTO vip_plans (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($d));
    vipSyncLegacy($newCode, $d, $legacyPriceKey, $admin);
    Security::audit((int)$admin['id'], 'vip.plan_create', 'vip_plan', $newCode, $d);
    ok(['code' => $newCode], 201);
}

if ($code === null) fail('کد طرح مشخص نشده است');
$plan = DB::row('SELECT * FROM vip_plans WHERE code=? LIMIT 1', [$code]);
if (!$plan) fail('طرح VIP یافت نشد', 404);

if ($m === 'PATCH' || $m === 'PUT') {
    $d = vipClean(false);
    if (!$d) fail('هیچ تغییری ارسال نشد');
    $sets = [];
    foreach ($d as $k => $_) $sets[] = "$k=?";
    DB::run('UPDATE vip_plans SET ' . implode(', ', $sets) . ' WHERE code=?', array_merge(array_values($d), [$code]));
    vipSyncLegacy($code, $d, $legacyPriceKey, $admin);
    Security::audit((int)$admin['id'], 'vip.plan_update', 'vip_plan', $code, $d);
    ok(['code' => $code]);
}

if ($m === 'DELETE') {
    $subs = (int)DB::val('SELECT COUNT(*) FROM users WHERE vip_plan=? AND is_vip=1', [$code]);
    if ($subs > 0 || isset($legacyPriceKey[$code])) {
        // طرح دارای مشترک یا طرح پایه: فقط غیرفعال می‌شود
        DB::run('UPDATE vip_plans SET is_active=0 WHERE code=?', [$code]);
        Security::audit((int)$admin['id'], 'vip.plan_deactivate', 'vip_plan', $code, ['subscribers' => $subs]);
        ok(['code' => $code, 'deactivated' => true, 'message' => 'طرح دارای مشترک فعال یا طرح پایه است و فقط غیرفعال شد']);
    }
    DB::run('DELETE FROM vip_plans WHERE code=?', [$code]);
    Security::audit((int)$admin['id'], 'vip.plan_delete', 'vip_plan', $code, ['title' => $plan['title']]);
    ok(['code' => $code, 'deleted' => true]);
}

fail('متد نامعتبر', 405);
