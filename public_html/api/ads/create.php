<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();

$category      = trim((string)input('category', ''));
$title         = trim((string)input('title', ''));
$description   = trim((string)input('description', ''));
$termsText     = trim((string)input('terms_text', ''));
$link          = safeUrl(input('link', ''));
$need          = max(1, min(100000, (int)input('need', 1)));
$rewardType    = trim((string)input('reward_type', 'cash'));
$rewardAmount  = max(0, (int)input('reward_amount', 0));
$swapLink      = safeUrl(input('swap_link', ''));
$swapType      = trim((string)input('swap_type', 'one'));
$verifyMethod  = trim((string)input('verify_method', 'auto'));
$secretCode    = trim((string)input('secret_code', ''));
$minReputation = max(0, min(95, (int)input('min_reputation', 0)));
$maxTimeHours  = max(1, min(168, (int)input('max_time_hours', 24)));
$pin           = (bool)input('pin', false);
$urgent        = (bool)input('urgent', false);
$push          = (bool)input('push', false);

$allowedCats = ['telegram', 'join', 'follow', 'like', 'app', 'instagram', 'youtube', 'other'];
if (!in_array($category, $allowedCats, true)) fail('دسته‌بندی انتخاب‌شده نامعتبر است');
if (mb_strlen($title) < 4 || mb_strlen($title) > 200) fail('عنوان آگهی باید بین ۴ تا ۲۰۰ کاراکتر باشد');
if ($link === '') fail('لینک هدف باید یک آدرس معتبر با http:// یا https:// باشد');
if (!in_array($rewardType, ['cash', 'swap', 'both'], true)) fail('نوع پاداش نامعتبر است');
if (!in_array($verifyMethod, ['auto', 'screenshot', 'manual', 'code'], true)) fail('روش تایید نامعتبر است');
if ($verifyMethod === 'code' && mb_strlen($secretCode) < 2) fail('برای تایید با کد، وارد کردن کد مخفی الزامی است');
if (in_array($rewardType, ['swap', 'both'], true) && $swapLink === '') {
    fail('برای آگهی‌های تبادلی، وارد کردن لینک رفرال معتبر شما الزامی است');
}
if ($rewardType !== 'swap' && $rewardAmount < 1000) {
    fail('حداقل پاداش نقدی برای هر نفر ۱,۰۰۰ تومان است');
}

// جلوگیری از ثبت تکراری آگهی مشابه در ۶۰ ثانیه اخیر
$dupSince = date('Y-m-d H:i:s', time() - 60);
$dupAd = DB::val(
    'SELECT id FROM ads WHERE owner_id=? AND title=? AND created_at > ? LIMIT 1',
    [$user['id'], $title, $dupSince]
);
if ($dupAd) {
    fail('این آگهی لحظاتی پیش ثبت شده است. از ارسال مجدد خودداری فرمایید.', 409);
}

$baseFee     = (int)getSetting('ad_fee', 2000);
$pinPrice    = (int)getSetting('pin_price', 10000);
$urgentPrice = (int)getSetting('urgent_price', 15000);
$pushPrice   = (int)getSetting('push_price', 50000);

// اعمال تخفیف کارمزد ثبت آگهی برای کاربران VIP فعال
$fee = $baseFee;
if (!empty($user['is_vip'])) {
    $vipDisc = 50;
    try {
        if (!empty($user['vip_plan'])) {
            $vp = DB::row('SELECT fee_discount_pct FROM vip_plans WHERE code=? LIMIT 1', [$user['vip_plan']]);
            if ($vp) $vipDisc = (int)$vp['fee_discount_pct'];
        }
    } catch (Throwable $e) {}
    $fee = max(0, (int)round($baseFee * (100 - $vipDisc) / 100));
}

$promote    = ($pin ? $pinPrice : 0) + ($urgent ? $urgentPrice : 0) + ($push ? $pushPrice : 0);
$budgetLock = $rewardType !== 'swap' ? ($rewardAmount * $need) : 0;
$totalCost  = $fee + $promote + $budgetLock;

try {
    DB::begin();

    $now = date('Y-m-d H:i:s');
    $pinnedUntil = $pin ? date('Y-m-d H:i:s', time() + 86400) : null;
    $urgentUntil = $urgent ? date('Y-m-d H:i:s', time() + 86400) : null;

    DB::run(
        "INSERT INTO ads
         (owner_id, category, title, description, terms_text, link, need, reward_type,
          reward_amount, swap_link, swap_type, verify_method, secret_code, min_reputation, max_time_hours,
          is_pinned, pinned_until, is_urgent, urgent_until, has_push,
          budget_locked, fee_paid, promote_paid, status, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?)",
        [
            $user['id'], $category, $title, $description, $termsText ?: null, $link, $need, $rewardType,
            $rewardAmount, $swapLink ?: null, $swapType, $verifyMethod, $secretCode ?: null, $minReputation, $maxTimeHours,
            $pin ? 1 : 0, $pinnedUntil, $urgent ? 1 : 0, $urgentUntil, $push ? 1 : 0,
            $budgetLock, $fee, $promote, $now
        ]
    );
    $adId = (int)DB::lastId();

    $ledgerRes = Ledger::lockAdBudget(
        (int)$user['id'],
        $adId,
        $budgetLock,
        $fee + $promote,
        "ثبت آگهی #{$adId}: {$title}",
        "ad_create_{$adId}"
    );

    awardAchievement((int)$user['id'], 'first_ad');
    Security::audit((int)$user['id'], 'ad.create', 'ad', $adId, ['total_cost' => $totalCost, 'budget_locked' => $budgetLock]);

    DB::commit();
    ok([
        'ad_id'         => $adId,
        'total_cost'    => $totalCost,
        'fee_paid'      => $fee,
        'promote_paid'  => $promote,
        'budget_locked' => $budgetLock,
        'balance_after' => $ledgerRes['balance_after'],
    ], 201);
} catch (Throwable $e) {
    DB::rollback();
    failSafe('خطا در ثبت آگهی', $e);
}
