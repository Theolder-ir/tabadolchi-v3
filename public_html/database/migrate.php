<?php
/**
 * تبادل‌چی v2 — ابزار خط فرمان (CLI) مهاجرت دیتابیس و ساخت امن مدیر کل
 * استفاده در ترمینال سرور:
 *   php database/migrate.php status
 *   php database/migrate.php up
 *   php database/migrate.php make-super-admin 09123456789 "نام مدیر کل"
 */

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('This script can only be run from CLI.');
}

require_once __DIR__ . '/../core/helpers.php';

$cmd = $argv[1] ?? 'status';

if ($cmd === 'status') {
    $rows = DB::rows('SELECT * FROM schema_migrations ORDER BY applied_at ASC');
    echo "=== Tabadolchi Schema Migrations ===\n";
    foreach ($rows as $r) {
        echo "[✓] {$r['version']} — {$r['description']} ({$r['applied_at']})\n";
    }
    exit(0);
}

if ($cmd === 'up') {
    $pdo = DB::get();
    $files = [
        __DIR__ . '/install.sql',
        __DIR__ . '/migrations/001_v1_to_v2_upgrade.sql',
        __DIR__ . '/migrations/002_v3_admin.sql',
    ];
    if (!DB::isSqlite()) {
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
        $pdo->exec("SET NAMES utf8mb4");
    }
    $ok = 0;
    $skip = 0;
    foreach ($files as $sqlFile) {
        if (!file_exists($sqlFile)) continue;
        $sql = file_get_contents($sqlFile);
        $buffer = '';
        foreach (explode("\n", (string)$sql) as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '--')) continue;
            $buffer .= $line . "\n";
            if (str_ends_with(rtrim($line), ';')) {
                $stmt = trim($buffer);
                $buffer = '';
                if (strlen($stmt) <= 5) continue;
                if (preg_match('/^ALTER\s+TABLE\s+`?([a-zA-Z0-9_]+)`?\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?\s+/i', $stmt, $m)) {
                    $stmt = preg_replace('/(\bADD\s+COLUMN)\s+IF\s+NOT\s+EXISTS\s+/i', '$1 ', $stmt, 1);
                }
                try {
                    $pdo->exec($stmt);
                    $ok++;
                } catch (PDOException $e) {
                    $driverCode = (int)($e->errorInfo[1] ?? 0);
                    if (in_array((string)$e->getCode(), ['42S01', '42S21', '23000'], true) || in_array($driverCode, [1050, 1060, 1061, 1062], true)) {
                        $skip++;
                    } else {
                        fwrite(STDERR, "⚠️ خطا در اجرای دستور: " . substr($stmt, 0, 100) . "\n" . $e->getMessage() . "\n");
                    }
                }
            }
        }
    }
    if (!DB::isSqlite()) {
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
    }
    echo "✅ مهاجرت انجام شد ({$ok} دستور اجرا شد، {$skip} مورد از قبل موجود بود).\n";
    exit(0);
}

if ($cmd === 'make-super-admin') {
    $phone = preg_replace('/\D/', '', $argv[2] ?? '');
    $name  = $argv[3] ?? 'مدیر کل سیستم';
    if (!preg_match('/^09\d{9}$/', $phone)) {
        fwrite(STDERR, "خطا: شماره موبایل معتبر وارد کنید (مثال: 09121234567)\n");
        exit(1);
    }
    $existing = DB::row('SELECT * FROM users WHERE phone=? LIMIT 1', [$phone]);
    if ($existing) {
        DB::run("UPDATE users SET is_admin=1, admin_role='super_admin', status='active', level='Diamond', reputation=100 WHERE id=?", [$existing['id']]);
        Security::audit((int)$existing['id'], 'cli.promote_super_admin', 'user', $existing['id'], ['phone' => $phone]);
        echo "✅ کاربر {$phone} (شناسه #{$existing['id']}) به مدیر کل (super_admin) ارتقا یافت.\n";
    } else {
        $refCode = 'TBD-' . strtoupper(bin2hex(random_bytes(3)));
        DB::run(
            "INSERT INTO users (name, phone, level, reputation, is_admin, admin_role, status, referral_code)
             VALUES (?, ?, 'Diamond', 100, 1, 'super_admin', 'active', ?)",
            [$name, $phone, $refCode]
        );
        $newId = (int)DB::lastId();
        Security::audit($newId, 'cli.create_super_admin', 'user', $newId, ['phone' => $phone]);
        echo "✅ مدیر کل جدید با شماره {$phone} و شناسه #{$newId} ایجاد شد.\n";
    }
    exit(0);
}

echo "دستور نامعتبر. دستورات مجاز: status | up | make-super-admin <phone> [name]\n";
