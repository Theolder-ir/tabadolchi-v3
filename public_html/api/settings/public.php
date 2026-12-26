<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$rows = DB::rows('SELECT `key`, `value`, version FROM settings');
$cfg  = array_column($rows, 'value', 'key');

$vipPlans = [];
try {
    $vipPlans = DB::rows('SELECT * FROM vip_plans WHERE is_active=1 ORDER BY price ASC');
    foreach ($vipPlans as &$vp) {
        $vp['price']               = (int)$vp['price'];
        $vp['duration_days']       = (int)$vp['duration_days'];
        $vp['fee_discount_pct']    = (int)$vp['fee_discount_pct'];
        $vp['commission_disc_pct'] = (int)$vp['commission_disc_pct'];
        $vp['daily_task_limit']    = (int)$vp['daily_task_limit'];
        $vp['features']            = json_decode((string)$vp['features_json'], true) ?: [];
        unset($vp['features_json']);
    }
} catch (Throwable $e) {
    $vipPlans = [
        ['code' => 'basic', 'title' => 'اشتراک پایه (نقره‌ای)', 'price' => (int)($cfg['vip_basic_price'] ?? 49000), 'duration_days' => 30, 'fee_discount_pct' => 30, 'commission_disc_pct' => 25, 'features' => ['۳۰٪ تخفیف کارمزد ثبت آگهی', '۲۵٪ کارمزد کمتر در پاداش تسک']],
        ['code' => 'pro',   'title' => 'اشتراک حرفه‌ای (طلایی)', 'price' => (int)($cfg['vip_pro_price'] ?? 99000),   'duration_days' => 30, 'fee_discount_pct' => 50, 'commission_disc_pct' => 50, 'features' => ['۵۰٪ تخفیف کارمزد ثبت آگهی', '۵۰٪ کارمزد کمتر در پاداش تسک', 'پشتیبانی اختصاصی']],
        ['code' => 'biz',   'title' => 'اشتراک تجاری (الماس)',  'price' => (int)($cfg['vip_biz_price'] ?? 299000),  'duration_days' => 30, 'fee_discount_pct' => 100, 'commission_disc_pct' => 75, 'features' => ['ثبت آگهی بدون کارمزد پایه', '۷۵٪ تخفیف کمیسیون تسک', 'مدیریت اختصاصی کمپین']],
    ];
}

ok([
    'site_name'           => $cfg['site_name'] ?? 'تبادل‌چی',
    'maintenance_mode'    => (bool)($cfg['maintenance_mode'] ?? false),
    'ad_fee'              => (int)($cfg['ad_fee'] ?? 2000),
    'pin_price'           => (int)($cfg['pin_price'] ?? 10000),
    'urgent_price'        => (int)($cfg['urgent_price'] ?? 15000),
    'push_price'          => (int)($cfg['push_price'] ?? 50000),
    'min_withdraw'        => (int)($cfg['min_withdraw'] ?? 50000),
    'max_withdraw'        => (int)($cfg['max_withdraw'] ?? 10000000),
    'min_charge'          => (int)($cfg['min_charge'] ?? 10000),
    'max_charge'          => (int)($cfg['max_charge'] ?? 50000000),
    'platform_commission' => (int)($cfg['platform_commission'] ?? 5),
    'referral_reward'     => (int)($cfg['referral_reward'] ?? 5000),
    'otp_ttl_seconds'     => (int)($cfg['otp_ttl_seconds'] ?? 120),
    'vip_plans'           => $vipPlans,
]);
