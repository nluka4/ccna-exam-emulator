import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Runs before every test file. Database suites use TEST_DATABASE_URL (a disposable
 * database); without it they are skipped and a placeholder URL satisfies config parsing.
 * Imported assets go to a throwaway directory, never to the real application data.
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://placeholder:placeholder@127.0.0.1:1/placeholder';
if (!process.env.APP_DATA_DIR || !process.env.APP_DATA_DIR.includes('ccna-test-data')) {
  process.env.APP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ccna-test-data-'));
}
