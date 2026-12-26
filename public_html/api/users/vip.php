<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();

$planCode = trim((string)input('plan', ''));
$plan     = null;

try {
    $plan = DB::row('SELECT * FROM vip_plans WHERE code=? AND is_active=1 LIMIT 1', [$planCode]);
} catch (Throwable $e) {
    // Fallback to settings
}

if (!$plan) {
    $fallback = [
        'basic' => ['key' => 'vip_basic_price', 'days' => 30, 'title' => 'اشتراک پایه'],
        'pro'   => ['key' => 'vip_pro_price',   'days' => 30, 'title' => 'اشتراک حرفه‌ای'],
        'biz'   => ['key' => 'vip_biz_price',   'days' => 30, 'title' => 'اشتراک تجاری'],
    ];
    if (!isset($fallback[$planCode])) fail('طرح اشتراک انتخاب‌شده معتبر نیست');
    $price = (int)getSetting($fallback[$planCode]['key'], 0);
    $plan  = [
        'code'          => $planCode,
        'title'         => $fallback[$planCode]['title'],
        'price'         => $price,
        'duration_days' => $fallback[$planCode]['days'],
    ];
}

$price = (int)$plan['price'];
$days  = max(1, (int)$plan['duration_days']);
if ($price <= 0) fail('این طرح در حال حاضر غیرفعال است');

try {
    DB::begin();
    $w = Ledger::lockUserWallet((int)$user['id']);
    if ($w['balance'] < $price) {
        DB::rollback();
        fail('موجودی کیف‌پول کافی نیست. لطفاً ابتدا حساب خود را شارژ نمایید.');
    }

    $newBal = $w['balance'] - $price;
    // اگر از قبل VIP فعال دارد، به تاریخ فعلی اضافه شود
    $baseTime = (!empty($user['vip_until']) && strtotime($user['vip_until']) > time())
        ? strtotime($user['vip_until'])
        : time();
    $vipUntil = date('Y-m-d H:i:s', $baseTime + ($days * 86400));

    DB::run(
        'UPDATE users SET balance=?, is_vip=1, vip_plan=?, vip_until=? WHERE id=?',
        [$newBal, $planCode, $vipUntil, $user['id']]
    );

    Ledger::recordTransaction([
        'user_id'         => (int)$user['id'],
        'type'            => 'vip_purchase',
        'amount'          => -$price,
        'fee_amount'      => $price,
        'balance_before'  => $w['balance'],
        'balance_after'   => $newBal,
        'locked_before'   => $w['locked'],
        'locked_after'    => $w['locked'],
        'reference_type'  => 'vip',
        'idempotency_key' => 'vip_' . $user['id'] . '_' . $planCode . '_' . floor(time() / 10),
        'description'     => 'خرید/تمدید ' . $plan['title'] . ' (' . $days . ' روزه)',
        'status'          => 'done',
        'actor_id'        => (int)$user['id'],
    ]);

    notify(
        (int)$user['id'],
        'ok',
        'اشتراک VIP فعال شد 👑',
        $plan['title'] . ' تا تاریخ ' . substr($vipUntil, 0, 10) . ' برای حساب شما فعال گردید.'
    );
    Security::audit((int)$user['id'], 'user.vip_purchase', 'vip_plan', $planCode, ['price' => $price, 'vip_until' => $vipUntil]);
    DB::commit();

    ok(['vip_until' => $vipUntil, 'vip_plan' => $planCode, 'balance_after' => $newBal]);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در فعال‌سازی اشتراک VIP', $e);
}
