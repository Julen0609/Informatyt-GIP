import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  console.log("Testing grants without ALTER ROLE...");

  try {
    await client.query("GRANT USAGE ON SCHEMA extensions TO supabase_auth_admin;");
    console.log("GRANT USAGE ON SCHEMA extensions OK");
  } catch (e) {
    console.log("GRANT USAGE error:", e.message);
  }

  try {
    await client.query("GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO supabase_auth_admin;");
    console.log("GRANT EXECUTE ON extensions OK");
  } catch (e) {
    console.log("GRANT EXECUTE error:", e.message);
  }

  // Create wrapper functions in auth schema
  try {
    await client.query(`
      CREATE OR REPLACE FUNCTION auth.crypt(text, text) 
      RETURNS text 
      LANGUAGE sql 
      IMMUTABLE 
      SECURITY DEFINER
      SET search_path = extensions
      AS $$ SELECT extensions.crypt($1, $2); $$;

      CREATE OR REPLACE FUNCTION auth.gen_salt(text) 
      RETURNS text 
      LANGUAGE sql 
      IMMUTABLE 
      SECURITY DEFINER
      SET search_path = extensions
      AS $$ SELECT extensions.gen_salt($1); $$;

      GRANT EXECUTE ON FUNCTION auth.crypt(text, text) TO supabase_auth_admin;
      GRANT EXECUTE ON FUNCTION auth.gen_salt(text) TO supabase_auth_admin;
    `);
    console.log("Auth wrapper functions created OK!");
  } catch (e) {
    console.log("Create wrappers error:", e.message);
  }

  await client.end();
}

main().catch(err => console.error("Error:", err));
