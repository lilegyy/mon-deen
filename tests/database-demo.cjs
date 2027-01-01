// Démonstration locale en mémoire. Aucun service distant n’est contacté.
const { PGlite } = require('@electric-sql/pglite');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const sql = name => fs.readFileSync(path.join(__dirname, '..', 'supabase', name), 'utf8');
const demoUser = '11111111-1111-4111-8111-111111111111';

async function main() {
  const db = new PGlite();
  try {
    await db.exec(sql('schema.sql'));
    await db.exec(sql('seed.sql'));

    // Deux opérations indépendantes représentent l’écriture et la lecture.
    async function writePrayer(date, prayer, status) {
      await db.query(
        `INSERT INTO mon_deen.prayer_records (user_id, prayer_date, prayer_name, status)
         VALUES ($1, $2, $3, $4)`,
        [demoUser, date, prayer, status]
      );
    }

    async function readPrayer(date, prayer) {
      const result = await db.query(
        `SELECT prayer_date, prayer_name, status, revision
         FROM mon_deen.prayer_records
         WHERE user_id = $1 AND prayer_date = $2 AND prayer_name = $3`,
        [demoUser, date, prayer]
      );
      return result.rows[0];
    }

    await writePrayer('2026-12-25', 'fajr', 'owed');
    let record = await readPrayer('2026-12-25', 'fajr');
    assert.equal(record.status, 'owed');
    assert.equal(Number(record.revision), 1);
    console.log('Écriture fictive → lecture', {
      prayer: record.prayer_name, status: record.status, revision: Number(record.revision)
    });

    await db.query(
      `UPDATE mon_deen.prayer_records SET status = $1
       WHERE user_id = $2 AND prayer_date = $3 AND prayer_name = $4`,
      ['repaid', demoUser, '2026-12-25', 'fajr']
    );
    record = await readPrayer('2026-12-25', 'fajr');
    assert.equal(record.status, 'repaid');
    assert.equal(Number(record.revision), 2);
    console.log('Validation fictive → nouvelle lecture', {
      status: record.status, revision: Number(record.revision)
    });
    console.log('Test local réussi. Aucun échange avec Supabase ou un autre appareil.');
  } finally {
    await db.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
