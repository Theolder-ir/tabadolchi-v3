<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/security.php';

/**
 * تبادل‌چی v2 — موتور دفترکل مالی اتمیک (Atomic Financial Ledger)
 *
 * قواعد تضمین‌شده:
 * ۱. تمام تغییرات موجودی داخل تراکنش دیتابیس (Transaction) و با قفل ردیف (FOR UPDATE) انجام می‌شوند.
 * ۲. موجودی قابل برداشت (balance)، مسدودشده (locked) و در انتظار برداشت (pending) هرگز منفی نمی‌شوند.
 * ۳. هر تراکنش دارای شناسه یکتا (idempotency_key)، موجودی قبل و بعد، نوع مرجع و شناسه مرجع است.
 * ۴. تراکنش‌های ثبت‌شده تغییرناپذیرند (Immutable) و اصلاح فقط با تراکنش اصلاحی مستند انجام می‌شود.
 */
class Ledger {
    /**
     * قفل و خواندن وضعیت کیف پول کاربر
     */
    public static function lockUserWallet(int $userId): array {
        $u = DB::rowForUpdate('SELECT id, balance, locked, pending, status, is_vip, vip_until FROM users WHERE id=?', [$userId]);
        if (!$u) {
            throw new RuntimeException('کاربر یافت نشد');
        }
        return [
            'id'      => (int)$u['id'],
            'balance' => (int)$u['balance'],
            'locked'  => (int)$u['locked'],
            'pending' => (int)$u['pending'],
            'status'  => $u['status'],
            'is_vip'  => (bool)$u['is_vip'] && (empty($u['vip_until']) || strtotime($u['vip_until']) > time()),
        ];
    }

    /**
     * بررسی وجود کلید یکتا برای جلوگیری از پردازش تکراری (Idempotency)
     */
    public static function findByIdempotency(string $key): ?array {
        if ($key === '') return null;
        return DB::row('SELECT * FROM transactions WHERE idempotency_key=? LIMIT 1', [$key]);
    }

    /**
     * ثبت رکورد در دفترکل تراکنش‌ها
     */
    public static function recordTransaction(array $entry): int {
        DB::run(
            'INSERT INTO transactions
             (user_id, type, amount, fee_amount, balance_before, balance_after, locked_before, locked_after,
              ref_id, reference_type, reference_id, idempotency_key, description, status, actor_id, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [
                (int)$entry['user_id'],
                (string)$entry['type'],
                (int)$entry['amount'],
                (int)($entry['fee_amount'] ?? 0),
                (int)($entry['balance_before'] ?? 0),
                (int)$entry['balance_after'],
                (int)($entry['locked_before'] ?? 0),
                (int)($entry['locked_after'] ?? 0),
                $entry['ref_id'] ?? null,
                $entry['reference_type'] ?? null,
                isset($entry['reference_id']) ? (int)$entry['reference_id'] : null,
                $entry['idempotency_key'] ?? null,
                mb_substr((string)($entry['description'] ?? ''), 0, 250),
                (string)($entry['status'] ?? 'done'),
                isset($entry['actor_id']) ? (int)$entry['actor_id'] : null,
                date('Y-m-d H:i:s'),
            ]
        );
        return (int)DB::lastId();
    }

    /**
     * رزرو بودجه و کسر کارمزد ثبت آگهی به صورت اتمیک
     */
    public static function lockAdBudget(
        int $userId,
        int $adId,
        int $budgetToLock,
        int $feeAndPromote,
        string $description,
        string $idempotencyKey
    ): array {
        if ($budgetToLock < 0 || $feeAndPromote < 0) {
            throw new InvalidArgumentException('مبالغ بودجه و کارمزد نمی‌تواند منفی باشد');
        }
        $totalRequired = $budgetToLock + $feeAndPromote;
        $w = self::lockUserWallet($userId);
        if ($w['balance'] < $totalRequired) {
            throw new RuntimeException(
                'موجودی کافی نیست. مبلغ موردنیاز: ' . number_format($totalRequired) . ' تومان، موجودی فعلی: ' . number_format($w['balance']) . ' تومان'
            );
        }

        $newBalance = $w['balance'] - $totalRequired;
        $newLocked  = $w['locked'] + $budgetToLock;

        DB::run('UPDATE users SET balance=?, locked=? WHERE id=?', [$newBalance, $newLocked, $userId]);

        $txId = self::recordTransaction([
            'user_id'         => $userId,
            'type'            => 'lock',
            'amount'          => -$totalRequired,
            'fee_amount'      => $feeAndPromote,
            'balance_before'  => $w['balance'],
            'balance_after'   => $newBalance,
            'locked_before'   => $w['locked'],
            'locked_after'    => $newLocked,
            'reference_type'  => 'ad',
            'reference_id'    => $adId,
            'idempotency_key' => $idempotencyKey,
            'description'     => $description,
            'status'          => 'done',
            'actor_id'        => $userId,
        ]);

        return ['tx_id' => $txId, 'balance_after' => $newBalance, 'locked_after' => $newLocked];
    }

    /**
     * پرداخت پاداش تسک از بودجه قفل‌شده کارفرما به انجام‌دهنده (با کسر کمیسیون پلتفرم)
     */
    public static function settleTaskReward(
        int $adId,
        int $taskId,
        int $ownerId,
        int $doerId,
        int $grossReward,
        int $commissionPercent,
        string $adTitle,
        int $actorId
    ): array {
        $idemKey = "task_reward_{$taskId}";
        $existing = self::findByIdempotency($idemKey);
        if ($existing) {
            throw new RuntimeException('پاداش این تسک قبلاً پرداخت شده است');
        }

        if ($grossReward <= 0) {
            return ['net_reward' => 0, 'commission' => 0];
        }

        // قفل ردیف آگهی برای اطمینان از بودجه قفل‌شده کافی
        $ad = DB::rowForUpdate('SELECT id, budget_locked FROM ads WHERE id=?', [$adId]);
        if (!$ad || (int)$ad['budget_locked'] < $grossReward) {
            throw new RuntimeException('بودجه قفل‌شده آگهی برای پرداخت این پاداش کافی نیست');
        }

        // قفل کیف‌پول‌ها به ترتیب شناسه کاربر برای جلوگیری از Deadlock
        $firstId  = min($ownerId, $doerId);
        $secondId = max($ownerId, $doerId);
        $w1 = self::lockUserWallet($firstId);
        $w2 = $firstId === $secondId ? $w1 : self::lockUserWallet($secondId);

        $ownerWallet = $ownerId === $firstId ? $w1 : $w2;
        $doerWallet  = $doerId === $firstId ? $w1 : $w2;

        // تخفیف کمیسیون برای کاربران VIP انجام‌دهنده (نصف کمیسیون)
        // تخفیف کمیسیون VIP بر اساس پلن اشتراک (commission_disc_pct)، پیش‌فرض ۵۰٪
        $effectiveCommPct = max(0, $commissionPercent);
        if ($doerWallet['is_vip']) {
            $disc = 50;
            try {
                $plan = DB::val('SELECT p.commission_disc_pct FROM users u JOIN vip_plans p ON p.code=u.vip_plan WHERE u.id=?', [$doerId]);
                if ($plan !== null) $disc = max(0, min(100, (int)$plan));
            } catch (Throwable $e) {}
            $effectiveCommPct = (int)floor($commissionPercent * (100 - $disc) / 100);
        }
        $commission = (int)floor(($grossReward * $effectiveCommPct) / 100);
        $netReward  = max(0, $grossReward - $commission);

        $newOwnerLocked = max(0, $ownerWallet['locked'] - $grossReward);
        $newAdLocked    = max(0, (int)$ad['budget_locked'] - $grossReward);
        $newDoerBalance = $doerWallet['balance'] + $netReward;

        DB::run('UPDATE users SET locked=? WHERE id=?', [$newOwnerLocked, $ownerId]);
        DB::run('UPDATE ads SET budget_locked=? WHERE id=?', [$newAdLocked, $adId]);
        DB::run(
            'UPDATE users SET balance=?, reputation=LEAST(reputation+1, 100) WHERE id=?',
            [$newDoerBalance, $doerId]
        );

        self::recordTransaction([
            'user_id'         => $doerId,
            'type'            => 'reward',
            'amount'          => $netReward,
            'fee_amount'      => $commission,
            'balance_before'  => $doerWallet['balance'],
            'balance_after'   => $newDoerBalance,
            'locked_before'   => $doerWallet['locked'],
            'locked_after'    => $doerWallet['locked'],
            'reference_type'  => 'task',
            'reference_id'    => $taskId,
            'idempotency_key' => $idemKey,
            'description'     => 'پاداش تسک «' . $adTitle . '»' . ($commission > 0 ? ' (کسر ' . $effectiveCommPct . '٪ کارمزد)' : ''),
            'status'          => 'done',
            'actor_id'        => $actorId,
        ]);

        return [
            'gross_reward' => $grossReward,
            'net_reward'   => $netReward,
            'commission'   => $commission,
            'doer_balance' => $newDoerBalance,
        ];
    }
}
