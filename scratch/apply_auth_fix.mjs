import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  console.log("Fixing supabase_auth_admin permissions and search_path...");

  // Grant usage on extensions and public schemas
  await client.query(`GRANT USAGE ON SCHEMA extensions TO supabase_auth_admin;`);
  await client.query(`GRANT USAGE ON SCHEMA public TO supabase_auth_admin;`);
  await client.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO supabase_auth_admin;`);
  await client.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO supabase_auth_admin;`);

  // Grant all on auth schema
  await client.query(`GRANT USAGE ON SCHEMA auth TO supabase_auth_admin;`);
  await client.query(`GRANT ALL ON ALL TABLES IN SCHEMA auth TO supabase_auth_admin;`);
  await client.query(`GRANT ALL ON ALL SEQUENCES IN SCHEMA auth TO supabase_auth_admin;`);
  await client.query(`GRANT ALL ON ALL ROUTINES IN SCHEMA auth TO supabase_auth_admin;`);

  // Update role config for search_path
  await client.query(`ALTER ROLE supabase_auth_admin SET search_path = auth, extensions, public;`);

  console.log("Permissions and search_path updated successfully!");
  await client.end();
}

main().catch(err => console.error("Fix error:", err));
