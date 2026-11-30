import { execSync } from 'child_process';
import path from 'path';

/** Resets the disposable test database once per run when TEST_DATABASE_URL is set. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!/test/i.test(databaseName)) {
    throw new Error(`Refusing to reset "${databaseName}": TEST_DATABASE_URL must name a database containing "test".`);
  }
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    cwd: path.resolve(__dirname, '../..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
