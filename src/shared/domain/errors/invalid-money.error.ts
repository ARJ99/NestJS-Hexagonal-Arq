export class InvalidMoneyError extends Error {
  constructor(cents: number, reason?: string) {
    super(
      reason ??
        `Money must be a whole, non-negative number of cents (got ${String(cents)}).`,
    );
    this.name = 'InvalidMoneyError';
  }
}
