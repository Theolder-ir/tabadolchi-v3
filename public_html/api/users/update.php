<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (!in_array(method(), ['PATCH', 'POST'], true)) fail('متد نامعتبر', 405);
$user = requireAuth();

$fields = [];
$vals   = [];

$name = input('name');
if ($name !== null) {
    $fields[] = 'name=?';
    $vals[]   = mb_substr(trim((string)$name), 0, 80);
}

$bio = input('bio');
if ($bio !== null) {
    $fields[] = 'bio=?';
    $vals[]   = mb_substr(trim((string)$bio), 0, 300);
}

$sheba = input('sheba');
if ($sheba !== null) {
    $cleanSheba = strtoupper(preg_replace('/\s+/', '', (string)$sheba));
    if ($cleanSheba !== '' && !str_starts_with($cleanSheba, 'IR')) {
        $cleanSheba = 'IR' . $cleanSheba;
    }
    if ($cleanSheba !== '' && !Security::isValidSheba($cleanSheba)) {
        fail('شماره شبا باید با IR شروع شده و شامل ۲۴ رقم باشد (مجموعاً ۲۶ کاراکتر)');
    }
    $fields[] = 'sheba=?';
    $vals[]   = $cleanSheba;
}

$bankName = input('bank_name');
if ($bankName !== null) {
    $fields[] = 'bank_name=?';
    $vals[]   = mb_substr(trim((string)$bankName), 0, 60);
}

$accountOwner = input('account_owner');
if ($accountOwner !== null) {
    $fields[] = 'account_owner=?';
    $vals[]   = mb_substr(trim((string)$accountOwner), 0, 80);
}

foreach (['notif_operational', 'notif_promotional', 'privacy_hide_stats'] as $boolField) {
    $bv = input($boolField);
    if ($bv !== null) {
        $fields[] = "$boolField=?";
        $vals[]   = $bv ? 1 : 0;
    }
}

if (!$fields) fail('هیچ فیلدی برای بروزرسانی ارسال نشد');

$vals[] = $user['id'];
DB::run('UPDATE users SET ' . implode(', ', $fields) . ' WHERE id=?', $vals);
Security::audit((int)$user['id'], 'user.profile_update', 'user', $user['id']);
ok(['message' => 'اطلاعات پروفایل با موفقیت ذخیره شد']);
