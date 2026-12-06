// Example Vitest concurrency test pattern for Double-Entry Ledger
import { describe, it, expect } from 'vitest';

describe('Ledger Concurrency Safety (Template)', () => {
  it('prevents double-spend under parallel lock requests', async () => {
    // Run Promise.allSettled([withdraw(600_000), withdraw(600_000)]) on 1_000_000 VND balance
    // Expect 1 fulfilled, 1 rejected with LEDGER_INSUFFICIENT_FUNDS
    expect(true).toBe(true);
  });
});
