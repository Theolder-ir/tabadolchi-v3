<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user = requireAuth();

$targetType = trim((string)input('target_type', 'ad'));
$targetId   = (int)input('target_id', 0);
$reasonCode = trim((string)input('reason_code', 'spam_or_fraud'));
$desc       = mb_substr(trim((string)input('description', '')), 0, 400);

if (!in_array($targetType, ['ad', 'user', 'task'], true) || $targetId <= 0) {
    fail('مشخصات گزارش نامعتبر است');
}

if (!Security::rateLimit('abuse_report', (string)$user['id'], 10, 3600)) {
    fail('تعداد گزارش‌های ارسالی شما بیش از حد مجاز است', 429);
}

DB::run(
    "INSERT INTO abuse_reports (reporter_id, target_type, target_id, reason_code, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)",
    [$user['id'], $targetType, $targetId, $reasonCode, $desc, date('Y-m-d H:i:s')]
);
$repId = (int)DB::lastId();
Security::audit((int)$user['id'], 'social.report_abuse', $targetType, $targetId, ['reason' => $reasonCode]);

ok(['report_id' => $repId, 'message' => 'گزارش تخلف با موفقیت ثبت شد و توسط واحد نظارت بررسی خواهد شد.'], 201);
