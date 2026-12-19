import 'dotenv/config';
import pkg from 'pg';
const { Pool } = pkg;

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_CRtMz75BUFiy@ep-aged-pine-bju6dflt-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({ connectionString });

async function createEmailChangeOtpsTable() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.email_change_otps (
        id UUID PRIMARY KEY,
        admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
        new_email TEXT NOT NULL,
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 5,
        used BOOLEAN NOT NULL DEFAULT false,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_email_change_otps_admin_created
        ON public.email_change_otps(admin_id, created_at DESC);
    `);
    console.log('email_change_otps table ready.');
  } finally {
    client.release();
    await pool.end();
  }
}

createEmailChangeOtpsTable().catch((err) => {
  console.error('Failed to create email_change_otps table:', err);
  process.exit(1);
});
