import 'dotenv/config';
import pkg from 'pg';
const { Pool } = pkg;

const connectionString = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_CRtMz75BUFiy@ep-aged-pine-bju6dflt-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({ connectionString });

async function createResetTokensTable() {
  const client = await pool.connect();
  try {
    console.log('Creating password_reset_tokens table in Neon...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_reset_token_hash ON public.password_reset_tokens(token_hash);
    `);
    console.log('password_reset_tokens table ready.');
  } catch (err) {
    console.error('Failed to create table:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

createResetTokensTable();
