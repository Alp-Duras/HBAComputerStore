// Creates the first administrator from ADMIN_USERNAME, ADMIN_EMAIL and ADMIN_PASSWORD (Q-06).
// There is no admin self-registration; db:setup creates no users. Never touches the catalog.
import { z } from 'zod';
import { emailSchema, passwordMatchesIdentity, passwordSchema } from '@bha/shared';
import { databasePathsFromEnv } from '../src/config/config';
import { openAppDatabase } from '../src/db/app-database';
import { UserDao } from '../src/dao/user-dao';
import { PasswordService } from '../src/security/password';

// Same character rules as customer usernames, but reserved names such as "admin" are allowed here.
const envSchema = z.object({
  ADMIN_USERNAME: z
    .string({ error: 'ADMIN_USERNAME is required.' })
    .trim()
    .regex(
      /^[A-Za-z0-9](?:[A-Za-z0-9._-]{1,28}[A-Za-z0-9])$/,
      'ADMIN_USERNAME: 3–30 letters, numbers, dots, dashes or underscores.',
    ),
  ADMIN_EMAIL: emailSchema,
  ADMIN_PASSWORD: passwordSchema,
});

async function main(): Promise<void> {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`seed:admin needs valid admin settings in backend/.env:\n${lines.join('\n')}`);
  }
  const { ADMIN_USERNAME: username, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;
  if (passwordMatchesIdentity(password, { username, email })) {
    throw new Error('ADMIN_PASSWORD must not equal the admin username or email.');
  }

  const { appDbPath, catalogDbPath } = databasePathsFromEnv();
  const db = openAppDatabase(appDbPath, catalogDbPath);
  try {
    const users = new UserDao(db);
    const existing = users.findByUsername(username) ?? users.findByEmail(email);
    if (existing) {
      if (existing.role === 'admin') {
        console.log(
          `seed:admin: administrator "${existing.username}" already exists; nothing changed.`,
        );
        return;
      }
      throw new Error(`A customer account already uses "${username}" or "${email}".`);
    }
    const passwordHash = await new PasswordService().hash(password);
    const id = users.insert({
      username,
      email,
      passwordHash,
      firstName: 'Store',
      lastName: 'Administrator',
      phone: null,
      role: 'admin',
    });
    console.log(`seed:admin: created administrator "${username}" (user ${id}).`);
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error(`seed:admin failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
