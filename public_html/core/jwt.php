<?php
require_once __DIR__ . '/config.php';

class JWT {
    private static function secret(): string {
        if (!defined('JWT_SECRET') || strlen(JWT_SECRET) < 16) {
            if (defined('DEV_MODE') && DEV_MODE) {
                return 'dev_only_fallback_secret_tabadolchi_local_testing_key_2026';
            }
            throw new RuntimeException('JWT_SECRET در تنظیمات سرور تعریف نشده یا کوتاه‌تر از حد مجاز است.');
        }
        return JWT_SECRET;
    }

    public static function sign(array $payload, ?int $ttl = null): string {
        $header = self::b64(['alg' => 'HS256', 'typ' => 'JWT']);
        $now    = time();
        $payload['iat'] = $now;
        $payload['exp'] = $now + ($ttl ?? JWT_TTL);
        if (empty($payload['jti'])) {
            $payload['jti'] = bin2hex(random_bytes(16));
        }
        $body = self::b64($payload);
        $sig  = hash_hmac('sha256', "$header.$body", self::secret(), true);
        return "$header.$body." . rtrim(strtr(base64_encode($sig), '+/', '-_'), '=');
    }

    public static function verify(string $token): ?array {
        $parts = explode('.', $token);
        if (count($parts) !== 3) return null;
        [$headerRaw, $bodyRaw, $sig] = $parts;
        $header = json_decode(self::b64d($headerRaw), true);
        if (!is_array($header) || ($header['alg'] ?? '') !== 'HS256') {
            return null;
        }
        $expected = hash_hmac('sha256', "$headerRaw.$bodyRaw", self::secret(), true);
        $expected = rtrim(strtr(base64_encode($expected), '+/', '-_'), '=');
        if (!hash_equals($expected, $sig)) return null;
        $payload = json_decode(self::b64d($bodyRaw), true);
        if (!is_array($payload) || ($payload['exp'] ?? 0) < time()) return null;
        return $payload;
    }

    public static function hashToken(string $token): string {
        return hash('sha256', $token);
    }

    private static function b64(array $data): string {
        return rtrim(strtr(base64_encode(json_encode($data, JSON_UNESCAPED_UNICODE)), '+/', '-_'), '=');
    }

    private static function b64d(string $s): string {
        return (string)base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4));
    }
}
