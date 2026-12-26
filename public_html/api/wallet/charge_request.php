<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();

$amount    = (int)input('amount', 0);
$minCharge = (int)getSetting('min_charge', 10000);
$maxCharge = (int)getSetting('max_charge', 50000000);

if ($amount < $minCharge || $amount > $maxCharge) {
    fail('مبلغ شارژ باید بین ' . number_format($minCharge) . ' تا ' . number_format($maxCharge) . ' تومان باشد');
}

$orderNo = 'ORD-' . date('YmdHis') . '-' . strtoupper(bin2hex(random_bytes(3)));
$now     = date('Y-m-d H:i:s');

if (DEV_MODE) {
    $fakeAuth = 'FAKE_' . $user['id'] . '_' . $amount . '_' . bin2hex(random_bytes(6));
    DB::run(
        "INSERT INTO payment_orders (order_no, user_id, amount, gateway, authority, status, created_at)
         VALUES (?, ?, ?, 'sandbox_dev', ?, 'pending', ?)",
        [$orderNo, $user['id'], $amount, $fakeAuth, $now]
    );
    Ledger::recordTransaction([
        'user_id'         => (int)$user['id'],
        'type'            => 'charge',
        'amount'          => $amount,
        'balance_before'  => (int)$user['balance'],
        'balance_after'   => (int)$user['balance'],
        'locked_before'   => (int)$user['locked'],
        'locked_after'    => (int)$user['locked'],
        'ref_id'          => $fakeAuth,
        'reference_type'  => 'payment_order',
        'idempotency_key' => 'charge_init_' . $orderNo,
        'description'     => 'درخواست شارژ کیف‌پول (' . $orderNo . ')',
        'status'          => 'pending',
    ]);
    ok([
        'order_no'    => $orderNo,
        'authority'   => $fakeAuth,
        'payment_url' => SITE_URL . '/payment/fake.php?auth=' . urlencode($fakeAuth) . '&amount=' . $amount,
    ]);
}

$callback = SITE_URL . '/api/wallet/charge/verify';
$data     = zarinpalRequest($amount, 'شارژ کیف‌پول تبادل‌چی — سفارش ' . $orderNo, $callback);

if (($data['code'] ?? 0) !== 100 || empty($data['authority'])) {
    fail('خطا در اتصال به درگاه پرداخت زرین‌پال. لطفاً دقایقی دیگر تلاش کنید.', 502);
}

$authority = (string)$data['authority'];
DB::run(
    "INSERT INTO payment_orders (order_no, user_id, amount, gateway, authority, status, created_at)
     VALUES (?, ?, ?, 'zarinpal', ?, 'pending', ?)",
    [$orderNo, $user['id'], $amount, $authority, $now]
);

Ledger::recordTransaction([
    'user_id'         => (int)$user['id'],
    'type'            => 'charge',
    'amount'          => $amount,
    'balance_before'  => (int)$user['balance'],
    'balance_after'   => (int)$user['balance'],
    'locked_before'   => (int)$user['locked'],
    'locked_after'    => (int)$user['locked'],
    'ref_id'          => $authority,
    'reference_type'  => 'payment_order',
    'idempotency_key' => 'charge_init_' . $orderNo,
    'description'     => 'شارژ زرین‌پال (' . $orderNo . ')',
    'status'          => 'pending',
]);

$payUrl = (ZARINPAL_SANDBOX ? 'https://sandbox.zarinpal.com' : 'https://www.zarinpal.com') . '/pg/StartPay/' . $authority;
ok(['order_no' => $orderNo, 'authority' => $authority, 'payment_url' => $payUrl]);
