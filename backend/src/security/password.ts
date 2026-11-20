import argon2 from 'argon2';

/**
 * Argon2id password hashing with the library's secure defaults (ADR-008). The dummy verify lets
 * login spend the same work for unknown identifiers, so timing does not reveal accounts.
 */
export class PasswordService {
  private dummyHash: Promise<string> | undefined;

  /** An encoded `$argon2id$…` hash of the password. */
  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  /** Verifies a password against a stored hash; false on any mismatch or malformed hash. */
  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Spends one verification on a fixed hash; always resolves false. */
  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('dummy-password-for-timing-only');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
