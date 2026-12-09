import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const userId = "a3c6b169-54ef-4d96-8d48-7ff1b348fe60";
  const email = "testeur@gmail.com";

  console.log("Inserting identity for testeur@gmail.com...");
  await client.query(`
    INSERT INTO auth.identities (
      id,
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      $1::text,
      $1::uuid,
      jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true, 'phone_verified', false),
      'email',
      now(),
      now(),
      now()
    )
    ON CONFLICT (provider, provider_id) DO NOTHING;
  `, [userId, email]);

  console.log("Identity created for testeur@gmail.com successfully!");
  await client.end();
}

main().catch(err => console.error("Insert error:", err));
