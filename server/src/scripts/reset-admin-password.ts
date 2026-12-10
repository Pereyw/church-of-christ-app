import 'dotenv/config';
import { createInterface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { AccountToken } from '../database/entities/account-token.entity';
import { AuditLog } from '../database/entities/audit-log.entity';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { User } from '../database/entities/user.entity';
import dataSource from '../database/data-source';
import { PasswordHasher } from '../auth/password-hasher';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 16;
const MAX_PASSWORD_LENGTH = 256;

function askLine(prompt: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => {
    readline.question(prompt, (answer) => {
      readline.close();
      resolve(answer);
    });
  });
}

function askSecret(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) {
    return Promise.reject(new Error('Run this command in an interactive local terminal.'));
  }

  const wasRaw = stdin.isRaw;
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let value = '';
    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(wasRaw);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003' || character === '\u0004') {
          cleanup();
          reject(new Error('Password reset cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
        } else if (character >= ' ') {
          value += character;
        }
      }
    };
    stdin.on('data', onData);
  });
}

export async function resetAdminPassword(
  database: typeof dataSource,
  emailInput: string,
  password: string,
  hasher = new PasswordHasher(),
): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid administrator email.');
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`The new password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`);
  }

  await database.transaction(async (manager) => {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext('graceflow.admin_password_reset'))`);
    const user = await manager.getRepository(User).createQueryBuilder('user')
      .setLock('pessimistic_write')
      .where('LOWER(user.email) = :email', { email })
      .andWhere('user.role = :role', { role: 'administrator' })
      .andWhere('user.isActive = :isActive', { isActive: true })
      .getOne();
    if (!user) throw new Error('No active administrator matches that email.');

    user.passwordHash = await hasher.hash(password);
    user.mustChangePassword = false;
    await manager.getRepository(User).save(user);

    const now = new Date();
    await manager.getRepository(RefreshSession).createQueryBuilder()
      .update()
      .set({ revokedAt: now, lastUsedAt: now })
      .where('user_id = :userId AND revoked_at IS NULL', { userId: user.id })
      .execute();
    await manager.getRepository(AccountToken).createQueryBuilder()
      .update()
      .set({ consumedAt: now })
      .where('user_id = :userId AND consumed_at IS NULL', { userId: user.id })
      .execute();
    await manager.getRepository(AuditLog).save({
      actorUserId: user.id,
      action: 'auth.password.reset.local_cli',
      entityType: 'user',
      entityId: user.id,
      details: { source: 'local-cli' },
    });
  });
}

async function main() {
  const email = await askLine('Administrator email: ');
  const password = await askSecret('New password (input hidden): ');
  const confirmation = await askSecret('Confirm new password (input hidden): ');
  if (password !== confirmation) throw new Error('Passwords do not match.');
  if (await askLine('Type RESET to continue: ') !== 'RESET') throw new Error('Password reset cancelled.');

  await dataSource.initialize();
  try {
    await resetAdminPassword(dataSource, email, password);
  } finally {
    await dataSource.destroy();
  }
  stdout.write('Administrator password reset successfully.\n');
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Administrator password reset failed.');
    process.exitCode = 1;
  });
}
