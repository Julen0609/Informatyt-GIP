import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  // 1. Check current database and extensions
  const extRes = await client.query("SELECT extname, extversion FROM pg_extension;");
  console.log("Extensions:", extRes.rows.map(e => e.extname));

  // 2. Check pgcrypto (used by auth for passwords)
  const pgcrypto = await client.query(`
    SELECT n.nspname FROM pg_extension e 
    JOIN pg_namespace n ON e.extnamespace = n.oid 
    WHERE e.extname = 'pgcrypto';
  `);
  console.log("pgcrypto schema:", pgcrypto.rows);

  // 3. Test crypt function which GoTrue uses to verify passwords!
  try {
    const cryptTest = await client.query("SELECT extensions.crypt('test', extensions.gen_salt('bf'));");
    console.log("crypt test (extensions):", cryptTest.rows);
  } catch (e) {
    console.log("crypt test (extensions) error:", e.message);
  }

  try {
    const cryptTestPub = await client.query("SELECT public.crypt('test', public.gen_salt('bf'));");
    console.log("crypt test (public):", cryptTestPub.rows);
  } catch (e) {
    console.log("crypt test (public) error:", e.message);
  }

  try {
    const cryptTestAuth = await client.query("SELECT auth.crypt('test', auth.gen_salt('bf'));");
    console.log("crypt test (auth):", cryptTestAuth.rows);
  } catch (e) {
    console.log("crypt test (auth) error:", e.message);
  }

  // 4. Check permissions on extensions schema for supabase_auth_admin
  const extPerms = await client.query(`
    SELECT has_schema_privilege('supabase_auth_admin', 'extensions', 'USAGE') as has_ext_usage,
           has_schema_privilege('supabase_auth_admin', 'public', 'USAGE') as has_pub_usage;
  `);
  console.log("supabase_auth_admin schema perms:", extPerms.rows);

  // 5. Check search_path of supabase_auth_admin
  const roleConfig = await client.query(`
    SELECT rolname, rolconfig FROM pg_roles WHERE rolname = 'supabase_auth_admin';
  `);
  console.log("supabase_auth_admin config:", roleConfig.rows);

  await client.end();
}

main().catch(err => console.error("Error:", err));
