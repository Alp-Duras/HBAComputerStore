import type { Db, Statement } from '../db/database';

/** Cheap liveness queries against each part of the connection. */
export class HealthDao {
  private readonly mainStmt: Statement;
  private readonly catalogStmt: Statement;
  private readonly snapshotStmt: Statement;

  constructor(db: Db) {
    this.mainStmt = db.prepare('SELECT count(*) AS n FROM main.app_meta');
    this.catalogStmt = db.prepare('SELECT count(*) AS n FROM catalog.categories');
    this.snapshotStmt = db.prepare(
      'SELECT count(*) AS n FROM main.pricing_snapshot WHERE pricing_snapshot_id = 1',
    );
  }

  /** Returns true when the main database answers. */
  mainOk(): boolean {
    return (this.mainStmt.get() as { n: number }).n > 0;
  }

  /** Returns true when the attached catalog answers with its 8 categories. */
  catalogOk(): boolean {
    return (this.catalogStmt.get() as { n: number }).n === 8;
  }

  /** Returns true when the fixed CAD snapshot row exists. */
  snapshotOk(): boolean {
    return (this.snapshotStmt.get() as { n: number }).n === 1;
  }
}
