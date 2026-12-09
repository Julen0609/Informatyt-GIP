import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const owners = await client.query(`
    SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'auth';
  `);
  console.log("Auth tables and owners:", owners.rows);

  const schemaOwner = await client.query(`
    SELECT nspname, pg_catalog.pg_get_userbyid(nspowner) as owner FROM pg_namespace WHERE nspname = 'auth';
  `);
  console.log("Auth schema owner:", schemaOwner.rows);

  await client.end();
}

main().catch(err => console.error("Error:", err));
