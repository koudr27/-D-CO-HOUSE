import 'dotenv/config';
import pkg from 'pg';
import bcrypt from 'bcryptjs';
const { Pool } = pkg;

const connectionString = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_CRtMz75BUFiy@ep-aged-pine-bju6dflt-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({ connectionString });

async function seedAdmin() {
  const client = await pool.connect();
  try {
    const email = 'yt742628@gmail.com';
    const plainPassword = 'DecoHouse2026!';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(plainPassword, salt);

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT DEFAULT 'Admin',
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      INSERT INTO public.admins (email, password_hash, full_name, role)
      VALUES ($1, $2, 'Deco House Admin', 'admin')
      ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;
    `, [email, passwordHash]);

    console.log('Admin user seeded successfully with bcrypt hash.');
  } catch (err) {
    console.error('Failed to seed admin:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

seedAdmin();
