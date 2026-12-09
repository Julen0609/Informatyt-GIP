import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const idRes = await client.query("SELECT * FROM auth.identities WHERE user_id = 'a3c6b169-54ef-4d96-8d48-7ff1b348fe60';");
  console.log("Identities for testeur@gmail.com:", idRes.rows);

  const allIdentities = await client.query("SELECT id, user_id, provider, identity_data FROM auth.identities;");
  console.log("All identities in auth.identities:", allIdentities.rows);

  await client.end();
}

main().catch(err => console.error("Error:", err));
