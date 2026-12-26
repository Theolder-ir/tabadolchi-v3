<?php
require_once __DIR__ . '/config.php';

class DB {
    private static ?PDO $pdo = null;
    private static int $txDepth = 0;

    public static function isSqlite(): bool {
        return defined('DB_DRIVER') && DB_DRIVER === 'sqlite';
    }

    public static function get(): PDO {
        if (self::$pdo === null) {
            if (self::isSqlite()) {
                self::$pdo = new PDO('sqlite:' . DB_NAME, null, null, [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                ]);
                self::$pdo->exec('PRAGMA foreign_keys = ON');
                self::$pdo->exec('PRAGMA busy_timeout = 5000');
                self::$pdo->sqliteCreateFunction('NOW',      fn() => date('Y-m-d H:i:s'));
                self::$pdo->sqliteCreateFunction('CURDATE',  fn() => date('Y-m-d'));
                self::$pdo->sqliteCreateFunction('DATE_SUB', fn($d, $i) => date('Y-m-d H:i:s', strtotime("$d -$i")));
                self::$pdo->sqliteCreateFunction('DATE',     fn($d) => $d ? date('Y-m-d', strtotime((string)$d)) : null);
                self::$pdo->sqliteCreateFunction('MONTH',    fn($d) => $d ? (int)date('n', strtotime((string)$d)) : 0);
                self::$pdo->sqliteCreateFunction('YEAR',     fn($d) => $d ? (int)date('Y', strtotime((string)$d)) : 0);
                self::$pdo->sqliteCreateFunction('LEAST',    fn(...$a) => min($a));
                self::$pdo->sqliteCreateFunction('GREATEST', fn(...$a) => max($a));
            } else {
                $port = defined('DB_PORT') ? ';port=' . DB_PORT : '';
                $dsn  = 'mysql:host=' . DB_HOST . $port . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
                self::$pdo = new PDO($dsn, DB_USER, DB_PASS, [
                    PDO::ATTR_ERRMODE                  => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE       => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES         => false,
                    PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true,
                ]);
                self::$pdo->exec("SET time_zone = '+03:30'");
                self::$pdo->exec("SET NAMES utf8mb4");
            }
        }
        return self::$pdo;
    }

    public static function rows(string $sql, array $params = []): array {
        $st = self::get()->prepare($sql);
        $st->execute($params);
        return $st->fetchAll();
    }

    public static function row(string $sql, array $params = []): ?array {
        $st = self::get()->prepare($sql);
        $st->execute($params);
        $r = $st->fetch();
        return $r !== false ? $r : null;
    }

    /**
     * قفل ردیف برای عملیات حساس مالی (SELECT ... FOR UPDATE در MySQL)
     */
    public static function rowForUpdate(string $sql, array $params = []): ?array {
        if (!self::isSqlite() && !preg_match('/\bFOR\s+UPDATE\b/i', $sql)) {
            $sql .= ' FOR UPDATE';
        }
        return self::row($sql, $params);
    }

    public static function val(string $sql, array $params = []) {
        $row = self::row($sql, $params);
        return $row ? array_values($row)[0] : null;
    }

    public static function run(string $sql, array $params = []): PDOStatement {
        $st = self::get()->prepare($sql);
        $st->execute($params);
        return $st;
    }

    public static function lastId(): string {
        return self::get()->lastInsertId();
    }

    public static function begin(): void {
        if (self::$txDepth === 0) {
            self::get()->beginTransaction();
        }
        self::$txDepth++;
    }

    public static function commit(): void {
        if (self::$txDepth <= 0) return;
        self::$txDepth--;
        if (self::$txDepth === 0 && self::get()->inTransaction()) {
            self::get()->commit();
        }
    }

    public static function rollback(): void {
        if (self::$txDepth > 0 && self::get()->inTransaction()) {
            self::get()->rollBack();
        }
        self::$txDepth = 0;
    }
}
