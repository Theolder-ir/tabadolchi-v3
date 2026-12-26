# تبادل‌چی (Tabadolchi) — نسخه ۳

بازار تبادل رفرال و تسک: کاربران با شماره موبایل وارد می‌شوند، برای لینک دعوت، کانال یا اپلیکیشن خود آگهی ثبت می‌کنند و کاربران دیگر با انجام تسک پاداش نقدی یا تبادلی می‌گیرند. بودجه هر آگهی از قبل قفل (اسکرو) می‌شود، کیف‌پول با زرین‌پال شارژ و به شبا برداشت می‌شود، و پشتیبانی، داوری اختلاف، VIP، دعوت دوستان و دستاوردها هم دارد.

- **بک‌اند:** PHP 8.1+ و MySQL 5.7+ / MariaDB (بدون فریم‌ورک، PDO و prepared statements)
- **لندینگ:** `landing.html` در آدرس `/`
- **وب‌اپ کاربر (PWA):** `/frontend/`
- **پنل مدیریت:** `/admin/`
- بدون هیچ وابستگی خارجی (فونت وزیرمتن محلی است، بدون Google Fonts/CDN) تا داخل ایران سریع بارگذاری شود.

## نصب و به‌روزرسانی روی هاست (cPanel)
1. از دیتابیس فعلی بکاپ بگیرید (phpMyAdmin → Export).
2. محتویات پوشه `public_html/` را در `public_html` هاست آپلود و جایگزین کنید. **فایل `.env` فعلی سرور را پاک نکنید** (در این مخزن نیست).
3. اگر `.env` ندارید، از `.env.example` کپی کنید و مقادیر را پر کنید (`DB_*`، `JWT_SECRET` حداقل ۶۴ کاراکتر تصادفی، کلید ایران‌پیامک، مرچنت زرین‌پال، `DEV_MODE=false`).
4. مهاجرت دیتابیس نسخه ۳ را اجرا کنید (ایمن و تکرارپذیر):
   - phpMyAdmin → Import → `public_html/database/migrations/002_v3_admin.sql`
   - یا در ترمینال: `php database/migrate.php up`
5. نصب تازه: `database/install.sql` و بعد مهاجرت‌های `migrations/` را به ترتیب ایمپورت کنید و مدیر کل بسازید: `php database/migrate.php make-super-admin 09xxxxxxxxx "نام"`.
6. پوشه‌های قدیمی و بکاپ‌های داخل `public_html` (zipها، `test`، `up`، `claude`، `downloaded_site`، `tabadolchi_fixed`، `api_debug.php`، `m.php`، `error_log`) را حذف کنید.

## تغییرات نسخه ۳
جزئیات کامل در [CHANGELOG.md](CHANGELOG.md).

## ساختار
```
public_html/
├── index.php            روتر API + سرو لندینگ
├── landing.html         لندینگ جدید (assets/landing/)
├── assets/fonts/        وزیرمتن محلی
├── frontend/            وب‌اپ کاربر (PWA)
├── admin/               پنل مدیریت (admin.js, admin-ui.js, admin-api.js)
├── api/                 اندپوینت‌های REST
├── core/                config, db, jwt, security (RBAC), ledger, helpers
├── database/            install.sql, migrate.php, migrations/
├── payment/fake.php     درگاه آزمایشی (فقط DEV_MODE)
└── uploads/             فایل‌های کاربران (اجرای اسکریپت غیرفعال)
```
