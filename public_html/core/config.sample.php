<?php
/**
 * تبادل‌چی — فایل نمونه تنظیمات محلی (config.sample.php)
 * در صورت عدم استفاده از فایل .env می‌توانید این فایل را به
 * core/config.local.php کپی کرده و مقادیر واقعی را وارد نمایید.
 */

define('DB_DRIVER', 'mysql'); // 'mysql' یا 'sqlite'
define('DB_HOST', 'localhost');
define('DB_NAME', 'your_database_name');
define('DB_USER', 'your_database_user');
define('DB_PASS', 'your_strong_database_password');
define('DB_CHARSET', 'utf8mb4');

// کلید امضای توکن (حداقل ۶۴ کاراکتر تصادفی)
define('JWT_SECRET', 'REPLACE_WITH_64_CHAR_RANDOM_HEX_SECRET');
define('JWT_TTL', 604800); // 7 days

// درگاه پیامک ایران‌پیامک / فراز اس‌ام‌اس
define('IRANPAYAMAK_API_KEY', '');
define('IRANPAYAMAK_PATTERN_CODE', '');
define('IRANPAYAMAK_LINE_NUMBER', '');

// درگاه پرداخت زرین‌پال
define('ZARINPAL_MERCHANT', '');
define('ZARINPAL_SANDBOX', false);

define('SITE_URL', 'https://yourdomain.ir');
define('DEV_MODE', false);
