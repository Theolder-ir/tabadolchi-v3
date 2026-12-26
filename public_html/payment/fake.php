<?php
require_once __DIR__ . '/../core/config.php';
if (!DEV_MODE) {
    http_response_code(404);
    die('Not found');
}

$auth   = htmlspecialchars((string)($_GET['auth'] ?? ''), ENT_QUOTES, 'UTF-8');
$amount = number_format((int)($_GET['amount'] ?? 0));
$verifyUrl = rtrim(SITE_URL, '/') . '/api/wallet/charge/verify?Authority=' . urlencode((string)($_GET['auth'] ?? '')) . '&Status=OK';
$cancelUrl = rtrim(SITE_URL, '/') . '/frontend/?payment=failed';
?><!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>درگاه پرداخت آزمایشی (Sandbox) — تبادل‌چی</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Vazirmatn,Tahoma,sans-serif;background:linear-gradient(135deg,#312E81,#4F46E5,#7C3AED);min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
  .card{background:#fff;border-radius:24px;padding:32px 28px;max-width:400px;width:100%;text-align:center;box-shadow:0 24px 64px rgba(0,0,0,.28)}
  .dev-badge{display:inline-block;background:#fef3c7;color:#92400e;font-size:.75rem;font-weight:700;padding:5px 12px;border-radius:20px;margin-bottom:16px;border:1px solid #fde68a}
  h1{font-size:1.15rem;color:#111827;margin-bottom:6px}
  .bank{font-size:.82rem;color:#6b7280;margin-bottom:22px}
  .amount-box{background:#eef2ff;border:1px solid #c7d2fe;border-radius:16px;padding:20px;margin-bottom:24px}
  .amount-label{font-size:.8rem;color:#4f46e5;margin-bottom:6px;font-weight:600}
  .amount-val{font-size:1.9rem;font-weight:900;color:#312e81}
  .btn{display:block;width:100%;padding:15px;border-radius:12px;font-size:.96rem;font-weight:700;cursor:pointer;border:none;margin-bottom:10px;text-decoration:none}
  .btn-pay{background:linear-gradient(135deg,#4338CA,#6366F1);color:#fff;box-shadow:0 6px 20px rgba(67,56,202,.3)}
  .btn-cancel{background:#f3f4f6;color:#4b5563}
</style>
</head>
<body>
<div class="card">
  <span class="dev-badge">شبیه‌ساز درگاه پرداخت (فقط محیط تست DEV_MODE)</span>
  <h1>پرداخت امن کیف‌پول تبادل‌چی</h1>
  <p class="bank">شناسه تراکنش: <?= $auth ?></p>
  <div class="amount-box">
    <div class="amount-label">مبلغ قابل پرداخت</div>
    <div class="amount-val"><?= $amount ?> تومان</div>
  </div>
  <a class="btn btn-pay" href="<?= htmlspecialchars($verifyUrl, ENT_QUOTES, 'UTF-8') ?>">تایید و تکمیل پرداخت موفق</a>
  <a class="btn btn-cancel" href="<?= htmlspecialchars($cancelUrl, ENT_QUOTES, 'UTF-8') ?>">انصراف و بازگشت</a>
</div>
</body>
</html>
