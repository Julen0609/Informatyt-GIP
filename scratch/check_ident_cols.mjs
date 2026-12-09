import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const cols = await client.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_schema = 'auth' AND table_name = 'identities';
  `);
  console.log("Columns of auth.identities:", cols.rows);

  const sample = await client.query("SELECT * FROM auth.identities LIMIT 1;");
  console.log("Sample identity row:", sample.rows[0]);

  await client.end();
}

main().catch(err => console.error("Error:", err));
