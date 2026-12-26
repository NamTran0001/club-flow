const { initDatabase, getPool, closeDatabase } = require('./src/config/database.js');

async function main() {
  initDatabase();
  const pool = getPool();
  const client = await pool.connect();
  
  try {
    const res = await client.query('SELECT id, name, application_start_date, application_end_date, interview_date FROM campaigns ORDER BY id');
    console.log('Campaigns in database:');
    res.rows.forEach(row => {
      console.log(`  ${row.id}: ${row.name}`);
      console.log(`    application_start_date: ${row.application_start_date}`);
      console.log(`    application_end_date: ${row.application_end_date}`);
      console.log(`    interview_date: ${row.interview_date}`);
    });
  } finally {
    client.release();
    await closeDatabase();
  }
}

main().catch(console.error);