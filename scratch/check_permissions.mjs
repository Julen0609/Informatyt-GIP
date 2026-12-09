import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  // Check grants on auth schema and tables to supabase_auth_admin
  const grantsRes = await client.query(`
    SELECT grantee, privilege_type, table_name
    FROM information_schema.table_privileges
    WHERE table_schema = 'auth' AND table_name = 'users';
  `);
  console.log("Grants on auth.users:", grantsRes.rows);

  // Check schema permissions on auth
  const schemaGrants = await client.query(`
    SELECT nspname, rolname, has_schema_privilege(rolname, nspname, 'USAGE') as has_usage
    FROM pg_namespace
    CROSS JOIN (SELECT 'anon'::text as rolname UNION SELECT 'authenticated' UNION SELECT 'service_role' UNION SELECT 'supabase_auth_admin') roles
    WHERE nspname = 'auth';
  `);
  console.log("Schema grants on auth:", schemaGrants.rows);

  // Check search_path for supabase_auth_admin or postgres
  const roleConfig = await client.query(`
    SELECT rolname, rolconfig FROM pg_roles WHERE rolname IN ('supabase_auth_admin', 'authenticator', 'anon', 'authenticated');
  `);
  console.log("Role config:", roleConfig.rows);

  // Let's test what password was set for testeur@gmail.com (by checking if instance_id or email_confirmed_at is set)
  const userDetails = await client.query(`
    SELECT id, email, instance_id, email_confirmed_at, banned_until, raw_app_meta_data, raw_user_meta_data, is_sso_user, deleted_at, role
    FROM auth.users
    WHERE email = 'testeur@gmail.com';
  `);
  console.log("User details:", userDetails.rows);

  await client.end();
}

main().catch(err => console.error("PG Error:", err));
