<?php
/**
 * تبادل‌چی v2 — نصب‌کننده و مهاجرت‌دهنده ایمن پایگاه داده
 * محافظت‌شده با توکن محیطی INSTALL_SECRET و فایل قفل .installed.lock
 * سازگار با MySQL 5.7 / 8.0 / 8.4 و MariaDB (اجرای Idempotent بدون خطای ستون تکراری)
 */
require_once __DIR__ . '/../core/config.php';
require_once __DIR__ . '/../core/db.php';

$lockFile = __DIR__ . '/.installed.lock';
if (file_exists($lockFile)) {
    http_response_code(403);
    die('<!DOCTYPE html><html lang="fa" dir="rtl"><body style="font-family:Tahoma;padding:40px;text-align:center"><h2>🔒 نصب قبلاً انجام شده است</h2><p>برای اجرای مجدد، ابتدا فایل <code>database/.installed.lock</code> را از روی سرور حذف کنید.</p></body></html>');
}

$secret = INSTALL_SECRET;
$providedKey = $_GET['key'] ?? '';
if ($secret === '' || !hash_equals($secret, (string)$providedKey)) {
    http_response_code(403);
    die('<!DOCTYPE html><html lang="fa" dir="rtl"><body style="font-family:Tahoma;padding:40px;text-align:center"><h2>403 Forbidden</h2><p>کلید نصب (INSTALL_SECRET در فایل .env) تنظیم نشده یا پارامتر <code>?key=</code> اشتباه است.</p></body></html>');
}

header('Content-Type: text/html; charset=UTF-8');
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<title>نصب و ارتقای دیتابیس تبادل‌چی v2</title>
<style>
  body{font-family:Vazirmatn,Tahoma,sans-serif;background:#0f172a;padding:30px;color:#f8fafc}
  .box{background:#1e293b;border-radius:16px;padding:28px;max-width:760px;margin:0 auto;border:1px solid #334155}
  h1{color:#818cf8;margin-bottom:10px;font-size:1.35rem}
  .step{padding:12px 16px;border-radius:10px;margin:8px 0;background:#0f172a;border:1px solid #334155;font-size:.9rem}
  .step.success{border-color:#10b981;color:#6ee7b7}
  .step.error{border-color:#ef4444;color:#fca5a5}
  .warn{background:#451a03;border:1px solid #f59e0b;border-radius:10px;padding:14px 18px;margin-top:18px;color:#fde68a}
</style>
</head>
<body>
<div class="box">
<h1>🛠️ نصب و مهاجرت پایگاه داده تبادل‌چی (نسخه ۲)</h1>
<?php
try {
    $pdo = DB::get();
    echo '<div class="step success">✅ اتصال به پایگاه داده برقرار شد.</div>';
} catch (Throwable $e) {
    echo '<div class="step error">❌ خطا در اتصال به دیتابیس: ' . htmlspecialchars($e->getMessage()) . '</div></div></body></html>';
    exit;
}

/**
 * بررسی وجود ستون در جدول برای سازگاری کامل با MySQL 5.7 / 8.0 / MariaDB
 */
function columnExists(PDO $pdo, string $table, string $column): bool {
    if (DB::isSqlite()) {
        $stmt = $pdo->query("PRAGMA table_info(`{$table}`)");
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $col) {
            if (strcasecmp($col['name'] ?? '', $column) === 0) return true;
        }
        return false;
    }
    $stmt = $pdo->prepare(
        "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?"
    );
    $stmt->execute([$table, $column]);
    return (int)$stmt->fetchColumn() > 0;
}

$files = [
    __DIR__ . '/install.sql',
    __DIR__ . '/migrations/001_v1_to_v2_upgrade.sql',
];

if (!DB::isSqlite()) {
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
    $pdo->exec("SET NAMES utf8mb4");
}

$okCount = 0;
$skipCount = 0;
$errCount = 0;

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

            // اگر دستور ALTER TABLE ... ADD COLUMN باشد، برای سازگاری با MySQL استاندارد:
            // ۱) عبارت IF NOT EXISTS را در صورت وجود حذف می‌کنیم
            // ۲) ابتدا وجود ستون را در INFORMATION_SCHEMA چک می‌کنیم تا خطای Duplicate Column رخ ندهد
            if (preg_match('/^ALTER\s+TABLE\s+`?([a-zA-Z0-9_]+)`?\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?\s+/i', $stmt, $m)) {
                $tblName = $m[1];
                $colName = $m[2];
                if (columnExists($pdo, $tblName, $colName)) {
                    $skipCount++;
                    continue;
                }
                $stmt = preg_replace('/(\bADD\s+COLUMN)\s+IF\s+NOT\s+EXISTS\s+/i', '$1 ', $stmt, 1);
            }

            try {
                $pdo->exec($stmt);
                $okCount++;
            } catch (PDOException $e) {
                $sqlState = (string)$e->getCode();
                $driverCode = (int)($e->errorInfo[1] ?? 0);
                // 1050: Table exists, 1060: Duplicate column, 1061: Duplicate key, 1062: Duplicate entry
                if (in_array($sqlState, ['42S01', '42S21', '23000'], true) || in_array($driverCode, [1050, 1060, 1061, 1062], true)) {
                    $skipCount++;
                } else {
                    $errCount++;
                    echo '<div class="step error">⚠️ ' . htmlspecialchars(substr($stmt, 0, 140)) . '<br><small>' . htmlspecialchars($e->getMessage()) . '</small></div>';
                }
            }
        }
    }
}

if (!DB::isSqlite()) {
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
}

if ($errCount === 0) {
    @file_put_contents($lockFile, date('c') . " Installed successfully\n");
    echo '<div class="step success">✅ ' . $okCount . ' دستور SQL با موفقیت اجرا شد' . ($skipCount > 0 ? " ({$skipCount} مورد از قبل موجود بود)" : '') . '. فایل قفل نصب ایجاد گردید.</div>';
    echo '<div class="warn">🔒 فایل قفل <code>database/.installed.lock</code> به صورت خودکار ساخته شد و دسترسی مجدد به این صفحه مسدود گردید. توصیه امنیتی: پس از اطمینان از صحت نصب، فایل <code>database/install.php</code> را نیز حذف نمایید.</div>';
} else {
    echo '<div class="step error">❌ نصب با ' . $errCount . ' خطا مواجه شد (' . $okCount . ' دستور موفق). فایل قفل ایجاد نشد تا پس از رفع مشکل بتوانید مجدداً صفحه را بارگذاری کنید.</div>';
}
?>
</div>
</body>
</html>
