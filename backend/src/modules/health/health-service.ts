import type { HealthDto } from '@bha/shared';
import type { HealthDao } from '../../dao/health-dao';

export class HealthService {
  constructor(private readonly dao: HealthDao) {}

  /** Reports each dependency. Database failures throw and become a 500. */
  async check(): Promise<HealthDto> {
    if (!this.dao.mainOk() || !this.dao.catalogOk() || !this.dao.snapshotOk()) {
      throw new Error('Database health check failed.');
    }
    return { status: 'ok', db: 'ok', catalog: 'ok', pricingSnapshot: 'ok' };
  }
}
