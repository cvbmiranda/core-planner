import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function ensureMigrationsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function applyMigration(filename: string, sql: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations WHERE filename = $1',
      [filename]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      await client.query('ROLLBACK');
      return false;
    }

    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [
      filename,
    ]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function migrate(): Promise<void> {
  await ensureMigrationsTable();

  const baseSchemaPath = path.join(__dirname, 'schema.sql');
  const baseSql = await readFile(baseSchemaPath, 'utf-8');
  const baseApplied = await applyMigration('001_schema.sql', baseSql);
  console.log(
    baseApplied ? 'Applied 001_schema.sql' : 'Skipped 001_schema.sql (already applied)'
  );

  const migrationsDir = path.join(__dirname, 'migrations');
  let files: string[];
  try {
    files = (await readdir(migrationsDir))
      .filter((name) => name.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return;
    }
    throw error;
  }

  for (const filename of files) {
    const filePath = path.join(migrationsDir, filename);
    const sql = await readFile(filePath, 'utf-8');
    const applied = await applyMigration(filename, sql);
    console.log(
      applied ? `Applied ${filename}` : `Skipped ${filename} (already applied)`
    );
  }

  console.log('Database migrations complete.');
}

migrate()
  .catch((error: unknown) => {
    console.error('Failed to apply database migrations:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
