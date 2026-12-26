-- ============================================================
-- تبادل‌چی — مهاجرت نسخه ۱ به نسخه ۲ (بدون حذف داده‌های قبلی)
-- سازگار با تمامی نسخه‌های MySQL (5.7 / 8.0 / 8.4) و MariaDB
-- ============================================================

-- ۰. ارتقای جدول تنظیمات (اضافه شدن ستون version پیش از درج مقادیر)
ALTER TABLE settings ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1 AFTER `value`;

-- ۱. ارتقای جدول کاربران و جدول‌های OTP
ALTER TABLE users MODIFY COLUMN status ENUM('active','blocked','pending','restricted') NOT NULL DEFAULT 'active';
ALTER TABLE users MODIFY COLUMN referral_code VARCHAR(16) DEFAULT NULL;
ALTER TABLE users MODIFY COLUMN invite_code VARCHAR(16) DEFAULT NULL;
ALTER TABLE users ADD COLUMN admin_role VARCHAR(40) DEFAULT NULL AFTER is_admin;
ALTER TABLE users ADD COLUMN vip_plan VARCHAR(30) DEFAULT NULL AFTER is_vip;
ALTER TABLE users ADD COLUMN tfa_pin_hash VARCHAR(255) DEFAULT NULL AFTER tfa_enabled;
ALTER TABLE users ADD COLUMN restriction_until DATETIME DEFAULT NULL AFTER status;
ALTER TABLE users ADD COLUMN admin_internal_note VARCHAR(500) DEFAULT NULL;
ALTER TABLE users ADD COLUMN suspicious_score SMALLINT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN account_owner VARCHAR(80) DEFAULT NULL AFTER bank_name;
ALTER TABLE users ADD COLUMN notif_operational TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN notif_promotional TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN privacy_hide_stats TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_login_at DATETIME DEFAULT NULL;

-- تنظیم نقش super_admin برای ادمین‌های قبلی
UPDATE users SET admin_role = 'super_admin' WHERE is_admin = 1 AND (admin_role IS NULL OR admin_role = '');

ALTER TABLE otps ADD COLUMN ip_address VARCHAR(45) DEFAULT NULL AFTER code;
ALTER TABLE otp_attempts ADD COLUMN ip_address VARCHAR(45) DEFAULT NULL AFTER phone;

-- ۲. ارتقای جدول آگهی‌ها
ALTER TABLE ads MODIFY COLUMN status ENUM('pending','approved','rejected','revision','paused','completed','cancelled','expired') NOT NULL DEFAULT 'pending';
ALTER TABLE ads MODIFY COLUMN admin_note VARCHAR(400) DEFAULT NULL;
ALTER TABLE ads ADD COLUMN terms_text VARCHAR(500) DEFAULT NULL AFTER description;
ALTER TABLE ads ADD COLUMN steps_json TEXT DEFAULT NULL AFTER terms_text;
ALTER TABLE ads ADD COLUMN secret_code VARCHAR(60) DEFAULT NULL AFTER verify_method;
ALTER TABLE ads ADD COLUMN min_reputation TINYINT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE ads ADD COLUMN max_time_hours SMALLINT UNSIGNED NOT NULL DEFAULT 24;
ALTER TABLE ads ADD COLUMN pinned_until DATETIME DEFAULT NULL AFTER is_pinned;
ALTER TABLE ads ADD COLUMN urgent_until DATETIME DEFAULT NULL AFTER is_urgent;

-- ۳. ارتقای جدول تسک‌ها
ALTER TABLE tasks MODIFY COLUMN status ENUM('progress','wait','done','rejected','dispute','cancelled','expired') NOT NULL DEFAULT 'progress';
ALTER TABLE tasks MODIFY COLUMN doer_note VARCHAR(400) DEFAULT NULL;
ALTER TABLE tasks MODIFY COLUMN owner_note VARCHAR(400) DEFAULT NULL;
ALTER TABLE tasks ADD COLUMN proof_file_url VARCHAR(500) DEFAULT NULL AFTER proof_url;
ALTER TABLE tasks ADD COLUMN proof_code VARCHAR(80) DEFAULT NULL AFTER proof_file_url;
ALTER TABLE tasks ADD COLUMN resubmit_count TINYINT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN commission_fee BIGINT NOT NULL DEFAULT 0 AFTER reward_paid;
ALTER TABLE tasks ADD COLUMN deadline_at DATETIME DEFAULT NULL;
ALTER TABLE tasks ADD COLUMN submitted_at DATETIME DEFAULT NULL;
ALTER TABLE tasks ADD COLUMN reviewed_at DATETIME DEFAULT NULL;

-- ۴. ارتقای جدول تراکنش‌ها (دفترکل مالی)
ALTER TABLE transactions MODIFY COLUMN type ENUM('charge','withdraw','lock','unlock','reward','fee','refund','dispute_credit','adjustment','vip_purchase','referral_bonus') NOT NULL;
ALTER TABLE transactions MODIFY COLUMN status ENUM('pending','done','failed','reversed') NOT NULL DEFAULT 'done';
ALTER TABLE transactions MODIFY COLUMN ref_id VARCHAR(80) DEFAULT NULL;
ALTER TABLE transactions MODIFY COLUMN description VARCHAR(250) DEFAULT NULL;
ALTER TABLE transactions ADD COLUMN fee_amount BIGINT NOT NULL DEFAULT 0 AFTER amount;
ALTER TABLE transactions ADD COLUMN balance_before BIGINT NOT NULL DEFAULT 0 AFTER fee_amount;
ALTER TABLE transactions ADD COLUMN locked_before BIGINT NOT NULL DEFAULT 0 AFTER balance_after;
ALTER TABLE transactions ADD COLUMN locked_after BIGINT NOT NULL DEFAULT 0 AFTER locked_before;
ALTER TABLE transactions ADD COLUMN reference_type VARCHAR(40) DEFAULT NULL AFTER ref_id;
ALTER TABLE transactions ADD COLUMN reference_id INT UNSIGNED DEFAULT NULL AFTER reference_type;
ALTER TABLE transactions ADD COLUMN idempotency_key VARCHAR(100) UNIQUE DEFAULT NULL AFTER reference_id;
ALTER TABLE transactions ADD COLUMN actor_id INT UNSIGNED DEFAULT NULL AFTER status;

-- ۵. ارتقای جدول برداشت‌ها، اختلاف‌ها، اعلان‌ها و تیکت‌ها
ALTER TABLE withdrawals MODIFY COLUMN admin_note VARCHAR(300) DEFAULT NULL;
ALTER TABLE withdrawals ADD COLUMN fee_amount BIGINT NOT NULL DEFAULT 0 AFTER amount;
ALTER TABLE withdrawals ADD COLUMN net_amount BIGINT NOT NULL DEFAULT 0 AFTER fee_amount;
ALTER TABLE withdrawals ADD COLUMN tracking_ref VARCHAR(80) DEFAULT NULL AFTER owner_name;
ALTER TABLE withdrawals ADD COLUMN admin_id INT UNSIGNED DEFAULT NULL AFTER status;

ALTER TABLE disputes MODIFY COLUMN status ENUM('open','need_info','resolved') NOT NULL DEFAULT 'open';
ALTER TABLE disputes MODIFY COLUMN admin_note VARCHAR(400) DEFAULT NULL;
ALTER TABLE disputes ADD COLUMN priority ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium' AFTER raised_by;
ALTER TABLE disputes ADD COLUMN admin_id INT UNSIGNED DEFAULT NULL AFTER winner;
ALTER TABLE disputes ADD COLUMN internal_note VARCHAR(400) DEFAULT NULL AFTER admin_note;

ALTER TABLE notifications ADD COLUMN category ENUM('operational','promotional','system') NOT NULL DEFAULT 'operational' AFTER icon;

ALTER TABLE tickets ADD COLUMN assigned_admin_id INT UNSIGNED DEFAULT NULL AFTER user_id;
ALTER TABLE tickets ADD COLUMN category ENUM('finance','task','ad','account','technical','other') NOT NULL DEFAULT 'other' AFTER assigned_admin_id;
ALTER TABLE tickets ADD COLUMN priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal' AFTER category;
ALTER TABLE tickets ADD COLUMN satisfaction_rating TINYINT UNSIGNED DEFAULT NULL;
ALTER TABLE tickets ADD COLUMN admin_internal_note VARCHAR(400) DEFAULT NULL;
ALTER TABLE tickets ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

ALTER TABLE ticket_messages ADD COLUMN attachment_url VARCHAR(500) DEFAULT NULL AFTER body;

-- ۶. ثبت مهاجرت در جدول schema_migrations
INSERT IGNORE INTO schema_migrations (version, description) VALUES
  ('2026_10_01_000001_v1_to_v2_upgrade', 'ارتقای کامل جداول نسخه ۱ به نسخه ۲');
