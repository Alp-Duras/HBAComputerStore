import type { CardMetadataInput } from '@bha/shared';

export type DeclineReason = 'declined_by_rule' | 'declined_test_card' | 'expired_card';

/** The documented decline test card `4000 0000 0000 0002`. */
export const DECLINE_TEST_LAST4 = '0002';

/**
 * Simulated card authorization, in process. A real store would hand this to a third-party
 * payment platform. Card numbers and CVVs are validated in the browser and never reach the
 * backend; this only sees brand, last 4, expiry and holder name. Rules: an expired card or the
 * decline test card is refused, then every Nth payment is declined (the specification's example
 * algorithm). The counter lives in memory and resets when the server restarts.
 */
export class SimulatedPayment {
  private counter = 0;

  constructor(
    private readonly denyEveryN: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Returns why the payment is declined, or null when it is approved. */
  authorize(card: CardMetadataInput): DeclineReason | null {
    const now = this.now();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    if (card.expYear < year || (card.expYear === year && card.expMonth < month)) {
      return 'expired_card';
    }
    if (card.last4 === DECLINE_TEST_LAST4) return 'declined_test_card';
    this.counter += 1;
    if (this.denyEveryN > 0 && this.counter % this.denyEveryN === 0) return 'declined_by_rule';
    return null;
  }
}
