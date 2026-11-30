import 'dotenv/config';
import dataSource from '../database/data-source';
import { User } from '../database/entities/user.entity';
import { AuditLog } from '../database/entities/audit-log.entity';
import { PasswordHasher } from '../auth/password-hasher';

async function bootstrapAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Set a valid BOOTSTRAP_ADMIN_EMAIL in the untracked server/.env file');
  if (!password || password.length < 16 || password.length > 256) throw new Error('Set a unique BOOTSTRAP_ADMIN_PASSWORD with at least 16 characters');

  await dataSource.initialize();
  try {
    await dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('graceflow.bootstrap_admin'))`);
      const users = manager.getRepository(User);
      const administratorCount = await users.countBy({ role: 'administrator' });
      if (administratorCount > 0) throw new Error('An administrator already exists; bootstrap is one-time only');
      const user = await users.save(users.create({
        email,
        fullName: process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Church Administrator',
        passwordHash: await new PasswordHasher().hash(password),
        role: 'administrator',
        isActive: true,
      }));
      await manager.getRepository(AuditLog).save({
        actorUserId: user.id,
        action: 'administrator.bootstrap.created',
        entityType: 'user',
        entityId: user.id,
        details: { role: 'administrator' },
      });
    });
    console.info('Administrator account created. Remove BOOTSTRAP_ADMIN_PASSWORD from server/.env now.');
  } finally {
    await dataSource.destroy();
    delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
  }
}

void bootstrapAdmin().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed');
  process.exitCode = 1;
});