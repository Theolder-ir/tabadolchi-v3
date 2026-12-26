-- ============================================================
-- تبادل‌چی v2 (Tabadolchi Enterprise) — Complete Database Schema
-- موتور: InnoDB · کاراکترست: utf8mb4_unicode_ci
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

-- ============================================================
-- 1. SCHEMA MIGRATIONS TRACKING
-- ============================================================
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(60) PRIMARY KEY,
  description VARCHAR(200) NOT NULL,
  applied_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. ROLES & PERMISSIONS (RBAC)
-- ============================================================
CREATE TABLE IF NOT EXISTS roles (
  slug        VARCHAR(40) PRIMARY KEY,
  title       VARCHAR(80) NOT NULL,
  description VARCHAR(250) DEFAULT NULL,
  is_system   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO roles (slug, title, description, is_system) VALUES
  ('super_admin',  'مدیر کل',         'دسترسی کامل به تمام بخش‌ها، مدیران و تنظیمات امنیتی', 1),
  ('operations',   'مدیر عملیات',     'مدیریت کاربران، آگهی‌ها، تسک‌ها، اختلاف‌ها و اعلان‌ها', 1),
  ('finance',      'مدیر مالی',       'مرکز مالی، تایید برداشت‌ها، شارژها، قیمت‌گذاری و خروجی گزارش مالی', 1),
  ('ad_moderator', 'ناظر آگهی‌ها',    'بررسی، تایید، رد و مدیریت آگهی‌ها و گزارش‌های تخلف', 1),
  ('support',      'اپراتور پشتیبانی','پاسخ‌گویی به تیکت‌ها و مشاهده وضعیت کاربران و تسک‌ها', 1),
  ('trust_safety', 'بازرس تخلفات',    'بررسی اختلاف‌ها، رفتارهای مشکوک، گزارش‌های تخلف و لاگ‌ها', 1),
  ('analyst',      'تحلیلگر داده',    'مشاهده داشبورد، نمودارها و گزارش‌های تحلیلی بدون امکان تغییر', 1);

CREATE TABLE IF NOT EXISTS role_permissions (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_slug      VARCHAR(40) NOT NULL,
  permission_key VARCHAR(80) NOT NULL,
  UNIQUE KEY uq_role_perm (role_slug, permission_key),
  FOREIGN KEY (role_slug) REFERENCES roles(slug) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(80)  NOT NULL DEFAULT '',
  phone             VARCHAR(20)  NOT NULL UNIQUE,
  avatar_url        VARCHAR(255) DEFAULT NULL,
  bio               VARCHAR(300) DEFAULT NULL,
  level             ENUM('Bronze','Silver','Gold','Diamond') NOT NULL DEFAULT 'Bronze',
  reputation        TINYINT UNSIGNED NOT NULL DEFAULT 75,
  balance           BIGINT NOT NULL DEFAULT 0,
  locked            BIGINT NOT NULL DEFAULT 0,
  pending           BIGINT NOT NULL DEFAULT 0,
  is_admin          TINYINT(1) NOT NULL DEFAULT 0,
  admin_role        VARCHAR(40) DEFAULT NULL,
  is_vip            TINYINT(1) NOT NULL DEFAULT 0,
  vip_plan          VARCHAR(30) DEFAULT NULL,
  vip_until         DATETIME    DEFAULT NULL,
  tfa_enabled       TINYINT(1) NOT NULL DEFAULT 0,
  tfa_pin_hash      VARCHAR(255) DEFAULT NULL,
  status            ENUM('active','blocked','pending','restricted') NOT NULL DEFAULT 'active',
  restriction_until DATETIME DEFAULT NULL,
  admin_internal_note VARCHAR(500) DEFAULT NULL,
  suspicious_score  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  referral_code     VARCHAR(16) UNIQUE,
  referred_by       INT UNSIGNED DEFAULT NULL,
  invite_code       VARCHAR(16) DEFAULT NULL,
  sheba             VARCHAR(30) DEFAULT NULL,
  bank_name         VARCHAR(60) DEFAULT NULL,
  account_owner     VARCHAR(80) DEFAULT NULL,
  notif_operational TINYINT(1) NOT NULL DEFAULT 1,
  notif_promotional TINYINT(1) NOT NULL DEFAULT 1,
  privacy_hide_stats TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at     DATETIME DEFAULT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (referred_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_phone (phone),
  INDEX idx_status (status),
  INDEX idx_referral_code (referral_code),
  INDEX idx_admin_role (is_admin, admin_role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. SESSIONS, OTP & RATE LIMITING
-- ============================================================
CREATE TABLE IF NOT EXISTS user_sessions (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  token_hash     VARCHAR(64) NOT NULL UNIQUE,
  device_label   VARCHAR(120) DEFAULT NULL,
  ip_address     VARCHAR(45) DEFAULT NULL,
  user_agent     VARCHAR(255) DEFAULT NULL,
  expires_at     DATETIME NOT NULL,
  revoked_at     DATETIME DEFAULT NULL,
  last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_active (user_id, revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otps (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  phone      VARCHAR(20) NOT NULL,
  code       VARCHAR(8)  NOT NULL,
  ip_address VARCHAR(45) DEFAULT NULL,
  expires_at DATETIME    NOT NULL,
  used       TINYINT(1)  NOT NULL DEFAULT 0,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_phone_code (phone, code),
  INDEX idx_phone_created (phone, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_attempts (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  phone      VARCHAR(20) NOT NULL,
  ip_address VARCHAR(45) DEFAULT NULL,
  created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_phone (phone, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  action_key  VARCHAR(50) NOT NULL,
  subject_key VARCHAR(80) NOT NULL,
  ip_address  VARCHAR(45) DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_action_subject (action_key, subject_key, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. ADS (CAMPAIGNS / REQUESTS)
-- ============================================================
CREATE TABLE IF NOT EXISTS ads (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id       INT UNSIGNED NOT NULL,
  category       ENUM('telegram','join','follow','like','app','instagram','youtube','other') NOT NULL,
  title          VARCHAR(200) NOT NULL,
  description    TEXT,
  terms_text     VARCHAR(500) DEFAULT NULL,
  steps_json     TEXT DEFAULT NULL,
  link           VARCHAR(500),
  need           INT UNSIGNED NOT NULL DEFAULT 1,
  done           INT UNSIGNED NOT NULL DEFAULT 0,
  reward_type    ENUM('cash','swap','both') NOT NULL DEFAULT 'cash',
  reward_amount  BIGINT NOT NULL DEFAULT 0,
  swap_link      VARCHAR(500),
  swap_type      ENUM('one','two') DEFAULT 'one',
  verify_method  ENUM('auto','screenshot','manual','code') NOT NULL DEFAULT 'auto',
  secret_code    VARCHAR(60) DEFAULT NULL,
  min_reputation TINYINT UNSIGNED NOT NULL DEFAULT 0,
  max_time_hours SMALLINT UNSIGNED NOT NULL DEFAULT 24,
  is_pinned      TINYINT(1) NOT NULL DEFAULT 0,
  pinned_until   DATETIME DEFAULT NULL,
  is_urgent      TINYINT(1) NOT NULL DEFAULT 0,
  urgent_until   DATETIME DEFAULT NULL,
  has_push       TINYINT(1) NOT NULL DEFAULT 0,
  status         ENUM('pending','approved','rejected','revision','paused','completed','cancelled','expired') NOT NULL DEFAULT 'pending',
  budget_locked  BIGINT NOT NULL DEFAULT 0,
  admin_note     VARCHAR(400),
  fee_paid       BIGINT NOT NULL DEFAULT 0,
  promote_paid   BIGINT NOT NULL DEFAULT 0,
  expires_at     DATETIME DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status),
  INDEX idx_owner (owner_id),
  INDEX idx_category (category),
  INDEX idx_pinned_urgent (is_pinned, is_urgent)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. TASKS & TASK STATE MACHINE HISTORY
-- ============================================================
CREATE TABLE IF NOT EXISTS tasks (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ad_id          INT UNSIGNED NOT NULL,
  doer_id        INT UNSIGNED NOT NULL,
  status         ENUM('progress','wait','done','rejected','dispute','cancelled','expired') NOT NULL DEFAULT 'progress',
  proof_url      VARCHAR(500),
  proof_file_url VARCHAR(500),
  proof_code     VARCHAR(80),
  doer_note      VARCHAR(400),
  owner_note     VARCHAR(400),
  resubmit_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  reward_paid    BIGINT NOT NULL DEFAULT 0,
  commission_fee BIGINT NOT NULL DEFAULT 0,
  deadline_at    DATETIME DEFAULT NULL,
  submitted_at   DATETIME DEFAULT NULL,
  reviewed_at    DATETIME DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ad_doer (ad_id, doer_id),
  FOREIGN KEY (ad_id)   REFERENCES ads(id)   ON DELETE CASCADE,
  FOREIGN KEY (doer_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_doer (doer_id),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_events (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id     INT UNSIGNED NOT NULL,
  actor_id    INT UNSIGNED DEFAULT NULL,
  from_status VARCHAR(30) DEFAULT NULL,
  to_status   VARCHAR(30) NOT NULL,
  note        VARCHAR(400) DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  INDEX idx_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. ATOMIC WALLET LEDGER & PAYMENT ORDERS
-- ============================================================
CREATE TABLE IF NOT EXISTS transactions (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED NOT NULL,
  type            ENUM('charge','withdraw','lock','unlock','reward','fee','refund','dispute_credit','adjustment','vip_purchase','referral_bonus') NOT NULL,
  amount          BIGINT NOT NULL,
  fee_amount      BIGINT NOT NULL DEFAULT 0,
  balance_before  BIGINT NOT NULL DEFAULT 0,
  balance_after   BIGINT NOT NULL DEFAULT 0,
  locked_before   BIGINT NOT NULL DEFAULT 0,
  locked_after    BIGINT NOT NULL DEFAULT 0,
  ref_id          VARCHAR(80),
  reference_type  VARCHAR(40) DEFAULT NULL,
  reference_id    INT UNSIGNED DEFAULT NULL,
  idempotency_key VARCHAR(100) UNIQUE DEFAULT NULL,
  description     VARCHAR(250),
  status          ENUM('pending','done','failed','reversed') NOT NULL DEFAULT 'done',
  actor_id        INT UNSIGNED DEFAULT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_type (type),
  INDEX idx_status (status),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_orders (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_no        VARCHAR(40) NOT NULL UNIQUE,
  user_id         INT UNSIGNED NOT NULL,
  amount          BIGINT NOT NULL,
  gateway         VARCHAR(30) NOT NULL DEFAULT 'zarinpal',
  authority       VARCHAR(80) UNIQUE DEFAULT NULL,
  ref_id          VARCHAR(80) DEFAULT NULL,
  status          ENUM('pending','verified','failed','expired') NOT NULL DEFAULT 'pending',
  callback_params TEXT DEFAULT NULL,
  verified_at     DATETIME DEFAULT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_status (user_id, status),
  INDEX idx_authority (authority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. WITHDRAWALS
-- ============================================================
CREATE TABLE IF NOT EXISTS withdrawals (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  amount       BIGINT NOT NULL,
  fee_amount   BIGINT NOT NULL DEFAULT 0,
  net_amount   BIGINT NOT NULL DEFAULT 0,
  sheba        VARCHAR(30) NOT NULL,
  bank_name    VARCHAR(60),
  owner_name   VARCHAR(80),
  tracking_ref VARCHAR(80) DEFAULT NULL,
  status       ENUM('wait','paid','rejected') NOT NULL DEFAULT 'wait',
  admin_id     INT UNSIGNED DEFAULT NULL,
  admin_note   VARCHAR(300),
  paid_at      DATETIME DEFAULT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status),
  INDEX idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. DISPUTES & DISPUTE MESSAGES
-- ============================================================
CREATE TABLE IF NOT EXISTS disputes (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id       INT UNSIGNED NOT NULL,
  raised_by     INT UNSIGNED NOT NULL,
  priority      ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  reason        TEXT,
  status        ENUM('open','need_info','resolved') NOT NULL DEFAULT 'open',
  winner        ENUM('doer','owner') DEFAULT NULL,
  admin_id      INT UNSIGNED DEFAULT NULL,
  admin_note    VARCHAR(400),
  internal_note VARCHAR(400),
  resolved_at   DATETIME DEFAULT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id)   REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (raised_by) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dispute_messages (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dispute_id INT UNSIGNED NOT NULL,
  sender_id  INT UNSIGNED NOT NULL,
  sender_role ENUM('doer','owner','admin') NOT NULL DEFAULT 'doer',
  body       TEXT NOT NULL,
  attachment_url VARCHAR(500) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (dispute_id) REFERENCES disputes(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id)  REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 10. NOTIFICATIONS & CAMPAIGNS
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  icon        ENUM('ok','warn','info','ad','money') NOT NULL DEFAULT 'info',
  category    ENUM('operational','promotional','system') NOT NULL DEFAULT 'operational',
  title       VARCHAR(150) NOT NULL,
  body        VARCHAR(400),
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  link_screen VARCHAR(60),
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_read (user_id, is_read),
  INDEX idx_user_cat (user_id, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_campaigns (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id       INT UNSIGNED NOT NULL,
  title          VARCHAR(150) NOT NULL,
  body           VARCHAR(400) NOT NULL,
  target_segment VARCHAR(40) NOT NULL DEFAULT 'all_active',
  category       ENUM('operational','promotional','system') NOT NULL DEFAULT 'promotional',
  sent_count     INT UNSIGNED NOT NULL DEFAULT 0,
  status         ENUM('scheduled','processing','completed','cancelled') NOT NULL DEFAULT 'completed',
  scheduled_at   DATETIME DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 11. SUPPORT TICKETS
-- ============================================================
CREATE TABLE IF NOT EXISTS tickets (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED NOT NULL,
  assigned_admin_id   INT UNSIGNED DEFAULT NULL,
  category            ENUM('finance','task','ad','account','technical','other') NOT NULL DEFAULT 'other',
  priority            ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  subject             VARCHAR(200) NOT NULL,
  status              ENUM('open','answered','closed') NOT NULL DEFAULT 'open',
  satisfaction_rating TINYINT UNSIGNED DEFAULT NULL,
  admin_internal_note VARCHAR(400) DEFAULT NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_messages (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_id      INT UNSIGNED NOT NULL,
  sender_id      INT UNSIGNED NOT NULL,
  body           TEXT NOT NULL,
  attachment_url VARCHAR(500) DEFAULT NULL,
  is_admin       TINYINT(1) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 12. SOCIAL, BOOKMARKS, FOLLOWERS, REVIEWS, ABUSE REPORTS & REFERRALS
-- ============================================================
CREATE TABLE IF NOT EXISTS ad_bookmarks (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  ad_id      INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_ad (user_id, ad_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (ad_id)   REFERENCES ads(id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS abuse_reports (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporter_id INT UNSIGNED NOT NULL,
  target_type ENUM('ad','user','task','message') NOT NULL DEFAULT 'ad',
  target_id   INT UNSIGNED NOT NULL,
  reason_code VARCHAR(50) NOT NULL DEFAULT 'spam_or_fraud',
  description VARCHAR(400) DEFAULT NULL,
  status      ENUM('pending','reviewed','dismissed','action_taken') NOT NULL DEFAULT 'pending',
  admin_id    INT UNSIGNED DEFAULT NULL,
  admin_note  VARCHAR(300) DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_follows (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  follower_id INT UNSIGNED NOT NULL,
  followed_id INT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_follow (follower_id, followed_id),
  FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS referrals (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inviter_id    INT UNSIGNED NOT NULL,
  invited_id    INT UNSIGNED NOT NULL UNIQUE,
  status        ENUM('pending','rewarded','flagged') NOT NULL DEFAULT 'pending',
  reward_amount BIGINT NOT NULL DEFAULT 0,
  qualified_at  DATETIME DEFAULT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_inviter (inviter_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 13. VIP PLANS & SUBSCRIPTIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS vip_plans (
  code               VARCHAR(30) PRIMARY KEY,
  title              VARCHAR(80) NOT NULL,
  price              BIGINT NOT NULL,
  duration_days      INT UNSIGNED NOT NULL DEFAULT 30,
  fee_discount_pct   TINYINT UNSIGNED NOT NULL DEFAULT 50,
  commission_disc_pct TINYINT UNSIGNED NOT NULL DEFAULT 50,
  daily_task_limit   INT UNSIGNED NOT NULL DEFAULT 100,
  features_json      TEXT DEFAULT NULL,
  is_active          TINYINT(1) NOT NULL DEFAULT 1,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO vip_plans (code, title, price, duration_days, fee_discount_pct, commission_disc_pct, daily_task_limit, features_json, is_active) VALUES
  ('basic', 'اشتراک پایه (نقره‌ای)', 49000,  30, 30, 25, 50,  '["۳۰٪ تخفیف کارمزد ثبت آگهی","۲۵٪ کارمزد کمتر در پاداش تسک","نشان VIP نقره‌ای در پروفایل"]', 1),
  ('pro',   'اشتراک حرفه‌ای (طلایی)', 99000,  30, 50, 50, 150, '["۵۰٪ تخفیف کارمزد ثبت آگهی","۵۰٪ کارمزد کمتر در پاداش تسک","اولویت بررسی آگهی و پشتیبانی اختصاصی"]', 1),
  ('biz',   'اشتراک تجاری (الماس)',  299000, 30, 100, 75, 500, '["ثبت آگهی بدون کارمزد پایه","۷۵٪ تخفیف کمیسیون تسک","۱ سنجاق رایگان هفتگی + مدیر حساب اختصاصی"]', 1);

-- ============================================================
-- 14. ACHIEVEMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS achievements (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(40) NOT NULL UNIQUE,
  emoji       VARCHAR(8),
  title       VARCHAR(80) NOT NULL,
  description VARCHAR(200)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO achievements (code, emoji, title, description) VALUES
  ('first_task',    '🏆', 'اولین تسک',        'اولین تسک خود را با موفقیت انجام دادید'),
  ('ten_tasks',     '🔥', '۱۰ تسک موفق',     '۱۰ تسک را با موفقیت تکمیل کردید'),
  ('million_earn',  '💰', 'درآمد ۱ میلیون',  'بیش از ۱ میلیون تومان از تسک‌ها کسب کردید'),
  ('five_star',     '⭐', 'امتیاز ۵ ستاره',   'اعتبار شما به ۹۵+ رسید'),
  ('hundred_tasks', '🚀', '۱۰۰ تسک',          '۱۰۰ تسک را با موفقیت تکمیل کردید'),
  ('golden_user',   '👑', 'کاربر طلایی',      'به سطح Gold ارتقا یافتید'),
  ('first_ad',      '🎯', 'اولین آگهی',        'اولین آگهی خود را ثبت کردید'),
  ('five_swaps',    '🔗', '۵ تبادل موفق',     '۵ تبادل رفرال موفق داشتید');

CREATE TABLE IF NOT EXISTS user_achievements (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id   INT UNSIGNED NOT NULL,
  ach_code  VARCHAR(40) NOT NULL,
  earned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq (user_id, ach_code),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 15. PLATFORM SETTINGS & PRICING / AUDIT HISTORY
-- ============================================================
CREATE TABLE IF NOT EXISTS settings (
  `key`      VARCHAR(60) PRIMARY KEY,
  `value`    VARCHAR(500) NOT NULL,
  version    INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO settings (`key`, `value`) VALUES
  ('ad_fee',              '2000'),
  ('pin_price',           '10000'),
  ('urgent_price',        '15000'),
  ('push_price',          '50000'),
  ('min_withdraw',        '50000'),
  ('max_withdraw',        '10000000'),
  ('min_charge',          '10000'),
  ('max_charge',          '50000000'),
  ('platform_commission', '5'),
  ('referral_reward',     '5000'),
  ('otp_ttl_seconds',     '120'),
  ('vip_basic_price',     '49000'),
  ('vip_pro_price',       '99000'),
  ('vip_biz_price',       '299000'),
  ('maintenance_mode',    '0'),
  ('site_name',           'تبادل‌چی'),
  ('site_url',            'https://tabadolchi.ir');

CREATE TABLE IF NOT EXISTS settings_history (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(60) NOT NULL,
  old_value  VARCHAR(500),
  new_value  VARCHAR(500) NOT NULL,
  version    INT UNSIGNED NOT NULL,
  changed_by INT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id     INT UNSIGNED DEFAULT NULL,
  action       VARCHAR(80) NOT NULL,
  target_type  VARCHAR(40) NOT NULL,
  target_id    VARCHAR(60) DEFAULT NULL,
  details_json TEXT DEFAULT NULL,
  reason       VARCHAR(300) DEFAULT NULL,
  ip_address   VARCHAR(45) DEFAULT NULL,
  user_agent   VARCHAR(255) DEFAULT NULL,
  request_id   VARCHAR(32) DEFAULT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_actor (actor_id),
  INDEX idx_action (action),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migrations (version, description) VALUES
  ('2026_10_01_000000_base_v2', 'نصب کامل اسکیمای نسخه ۲ تبادل‌چی');

SET FOREIGN_KEY_CHECKS = 1;
