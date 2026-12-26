export class InvalidMoneyError extends Error {
  constructor(value: unknown, reason?: string) {
    super(
      reason ??
        `Money must be a non-negative dollar amount with up to two decimals (got ${JSON.stringify(value)}).`,
    );
    this.name = 'InvalidMoneyError';
  }
}
