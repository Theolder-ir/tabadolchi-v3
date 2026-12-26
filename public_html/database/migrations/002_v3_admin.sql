-- ============================================================
-- تبادل‌چی — مهاجرت ۰۰۲: پنل مدیریت نسخه ۳ (RBAC ریزدانه، VIP، حالت تعمیر)
-- Idempotent: قابل اجرای مکرر. سازگار با MySQL 5.7 / 8.x و MariaDB 10.2+
-- بدون ADD COLUMN IF NOT EXISTS (در MySQL وجود ندارد) — از information_schema + PREPARE استفاده می‌شود.
-- version: 2026_12_26_000002_v3_admin
-- ============================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(60) PRIMARY KEY,
  description VARCHAR(200) NOT NULL,
  applied_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  slug        VARCHAR(40) PRIMARY KEY,
  title       VARCHAR(80) NOT NULL,
  description VARCHAR(250) DEFAULT NULL,
  is_system   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_slug      VARCHAR(40) NOT NULL,
  permission_key VARCHAR(80) NOT NULL,
  UNIQUE KEY uq_role_perm (role_slug, permission_key),
  FOREIGN KEY (role_slug) REFERENCES roles(slug) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vip_plans (
  code                VARCHAR(30) PRIMARY KEY,
  title               VARCHAR(80) NOT NULL,
  price               BIGINT NOT NULL,
  duration_days       INT UNSIGNED NOT NULL DEFAULT 30,
  fee_discount_pct    TINYINT UNSIGNED NOT NULL DEFAULT 50,
  commission_disc_pct TINYINT UNSIGNED NOT NULL DEFAULT 50,
  daily_task_limit    INT UNSIGNED NOT NULL DEFAULT 100,
  features_json       TEXT DEFAULT NULL,
  is_active           TINYINT(1) NOT NULL DEFAULT 1,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ۱. ستون‌ها و ایندکس‌های جدید
SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `roles` ADD COLUMN `updated_at` DATETIME NULL DEFAULT NULL', 'DO 0') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='roles' AND COLUMN_NAME='updated_at');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `vip_plans` ADD COLUMN `sort_order` INT NOT NULL DEFAULT 0', 'DO 0') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vip_plans' AND COLUMN_NAME='sort_order');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `vip_plans` ADD COLUMN `badge_color` VARCHAR(20) DEFAULT NULL', 'DO 0') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vip_plans' AND COLUMN_NAME='badge_color');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `tickets` ADD INDEX `idx_assigned_admin` (`assigned_admin_id`)', 'DO 0') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='tickets' AND INDEX_NAME='idx_assigned_admin');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `audit_logs` ADD INDEX `idx_target` (`target_type`, `target_id`)', 'DO 0') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='audit_logs' AND INDEX_NAME='idx_target');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `audit_logs` ADD INDEX `idx_actor_created` (`actor_id`, `created_at`)', 'DO 0') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='audit_logs' AND INDEX_NAME='idx_actor_created');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := (SELECT IF(COUNT(*)=0, 'ALTER TABLE `users` ADD INDEX `idx_admin_role` (`admin_role`)', 'DO 0') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND INDEX_NAME='idx_admin_role');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ۲. نقش‌های سیستمی (در صورت نبود)
INSERT IGNORE INTO roles (slug, title, description, is_system) VALUES
  ('super_admin',  'مدیر کل',          'دسترسی کامل به تمام بخش‌ها، مدیران و تنظیمات امنیتی', 1),
  ('operations',   'مدیر عملیات',      'مدیریت کاربران، آگهی‌ها، تسک‌ها، اختلاف‌ها و اعلان‌ها', 1),
  ('finance',      'مدیر مالی',        'مرکز مالی، تایید برداشت‌ها، قیمت‌گذاری و خروجی گزارش مالی', 1),
  ('ad_moderator', 'ناظر آگهی‌ها',     'بررسی، تایید، رد و مدیریت آگهی‌ها و گزارش‌های تخلف', 1),
  ('support',      'اپراتور پشتیبانی', 'پاسخ‌گویی به تیکت‌ها و مشاهده وضعیت کاربران و تسک‌ها', 1),
  ('trust_safety', 'بازرس تخلفات',     'بررسی اختلاف‌ها، رفتارهای مشکوک، گزارش‌های تخلف و لاگ‌ها', 1),
  ('analyst',      'تحلیلگر داده',     'مشاهده داشبورد، نمودارها و گزارش‌های تحلیلی بدون امکان تغییر', 1);

-- ۳. نگاشت کلیدهای قدیمی role_permissions به کلیدهای ریزدانه (فقط افزودن)
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'users.edit' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='users.manage') legacy_users_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'users.block' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='users.manage') legacy_users_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'users.sessions' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='users.manage') legacy_users_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'users.balance_adjust' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='finance.manage') legacy_finance_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'settings.view' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='pricing.view') legacy_pricing_view;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'settings.view' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='pricing.manage') legacy_pricing_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'settings.manage' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='pricing.manage') legacy_pricing_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'vip.manage' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='pricing.manage') legacy_pricing_manage;
INSERT IGNORE INTO role_permissions (role_slug, permission_key) SELECT role_slug, 'finance.view' FROM (SELECT role_slug FROM role_permissions WHERE permission_key='deposits.view') legacy_deposits_view;

-- ۴. بذر ماتریس پیش‌فرض نقش‌های سیستمی — فقط یک بار (اگر این نسخه قبلاً ثبت نشده باشد)
INSERT IGNORE INTO role_permissions (role_slug, permission_key)
SELECT seed.r, seed.p FROM (
  SELECT 'operations' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'operations' AS r, 'users.view' AS p
  UNION ALL SELECT 'operations' AS r, 'users.edit' AS p
  UNION ALL SELECT 'operations' AS r, 'users.block' AS p
  UNION ALL SELECT 'operations' AS r, 'users.sessions' AS p
  UNION ALL SELECT 'operations' AS r, 'ads.view' AS p
  UNION ALL SELECT 'operations' AS r, 'ads.review' AS p
  UNION ALL SELECT 'operations' AS r, 'ads.edit' AS p
  UNION ALL SELECT 'operations' AS r, 'ads.pin' AS p
  UNION ALL SELECT 'operations' AS r, 'tasks.view' AS p
  UNION ALL SELECT 'operations' AS r, 'tasks.manage' AS p
  UNION ALL SELECT 'operations' AS r, 'disputes.view' AS p
  UNION ALL SELECT 'operations' AS r, 'disputes.resolve' AS p
  UNION ALL SELECT 'operations' AS r, 'notifications.send' AS p
  UNION ALL SELECT 'operations' AS r, 'reports.view' AS p
  UNION ALL SELECT 'operations' AS r, 'abuse.manage' AS p
  UNION ALL SELECT 'operations' AS r, 'tickets.view' AS p
  UNION ALL SELECT 'operations' AS r, 'tickets.assign' AS p
  UNION ALL SELECT 'finance' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'finance' AS r, 'finance.view' AS p
  UNION ALL SELECT 'finance' AS r, 'finance.export' AS p
  UNION ALL SELECT 'finance' AS r, 'users.view' AS p
  UNION ALL SELECT 'finance' AS r, 'users.balance_adjust' AS p
  UNION ALL SELECT 'finance' AS r, 'withdrawals.view' AS p
  UNION ALL SELECT 'finance' AS r, 'withdrawals.resolve' AS p
  UNION ALL SELECT 'finance' AS r, 'disputes.view' AS p
  UNION ALL SELECT 'finance' AS r, 'settings.view' AS p
  UNION ALL SELECT 'finance' AS r, 'settings.manage' AS p
  UNION ALL SELECT 'finance' AS r, 'vip.manage' AS p
  UNION ALL SELECT 'finance' AS r, 'reports.view' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'ads.view' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'ads.review' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'ads.edit' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'tasks.view' AS p
  UNION ALL SELECT 'ad_moderator' AS r, 'abuse.manage' AS p
  UNION ALL SELECT 'support' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'support' AS r, 'tickets.view' AS p
  UNION ALL SELECT 'support' AS r, 'tickets.reply' AS p
  UNION ALL SELECT 'support' AS r, 'users.view' AS p
  UNION ALL SELECT 'support' AS r, 'tasks.view' AS p
  UNION ALL SELECT 'support' AS r, 'disputes.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'users.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'users.edit' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'users.block' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'users.sessions' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'users.view_phone' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'disputes.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'disputes.resolve' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'abuse.manage' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'tasks.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'audit.view' AS p
  UNION ALL SELECT 'trust_safety' AS r, 'reports.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'dashboard.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'reports.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'finance.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'ads.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'tasks.view' AS p
  UNION ALL SELECT 'analyst' AS r, 'users.view' AS p
) seed
WHERE NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version='2026_12_26_000002_v3_admin');

-- ۵. تنظیمات جدید
INSERT IGNORE INTO settings (`key`, `value`) VALUES ('maintenance_mode', '0');
INSERT IGNORE INTO settings (`key`, `value`) VALUES ('maintenance_message', '');

-- ۶. ترتیب نمایش طرح‌های VIP پیش‌فرض
UPDATE vip_plans SET sort_order = 1 WHERE code='basic' AND sort_order = 0;
UPDATE vip_plans SET sort_order = 2 WHERE code='pro'   AND sort_order = 0;
UPDATE vip_plans SET sort_order = 3 WHERE code='biz'   AND sort_order = 0;

-- ۷. ثبت نسخه مهاجرت
INSERT IGNORE INTO schema_migrations (version, description) VALUES
  ('2026_12_26_000002_v3_admin', 'پنل مدیریت نسخه ۳: RBAC ریزدانه، طرح‌های VIP، حالت تعمیر');
