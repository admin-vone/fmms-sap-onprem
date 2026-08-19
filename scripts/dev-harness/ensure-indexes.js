// Report and (optionally) create the unique indexes the models DECLARE but the database may not have.
//
// Why this exists: several routes write through the RAW DRIVER rather than a Mongoose model
// (app/api/departments/route.ts:88 is one), and the raw driver never builds indexes. Mongoose only
// builds them when a model is first used in a process. The result is a `unique: true` in a schema
// with no matching index in Mongo — the constraint reads as enforced and is not.
//
// Measured on the harness before this existed: `stocktransactions.transactionNumber` and
// `departments.code` were both declared unique with only `_id_` present, so duplicates persisted
// SILENTLY instead of raising E11000.
//
// SAFETY: a unique index CANNOT be built on a collection that already contains duplicates — the
// build fails. So this reports duplicates first and refuses to touch those collections. Read-only
// unless you pass --create.
//
//   node scripts/dev-harness/ensure-indexes.js            # report only
//   node scripts/dev-harness/ensure-indexes.js --create   # create where safe
//
// MONGODB_URI selects the database. On TYJ's server run the report FIRST and read it.
const path = require('path');
const { MongoClient } = require(path.resolve(__dirname, '../../node_modules/mongodb'));

const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';
const CREATE = process.argv.includes('--create');

// Fields declared `unique: true` in the models, with the collection they live in.
// An ARRAY is a compound unique index; the order matters and must match the model's declaration.
const UNIQUE_FIELDS = [
  ['stocktransactions', 'transactionNumber'],
  ['departments', 'code'],
  ['departments', 'name'],
  ['tickets', 'ticketId'],
  ['employees', 'email'],
  ['parts', 'partNumber'],
  ['parts', 'sku'],
  // models/Checklist.ts — the library's dedupe guard. Measured missing on the harness after a
  // reseed, which let a rename create a duplicate line (the harvest path was unaffected: it dedupes
  // through its upsert filter, not through this index).
  ['checklists', ['department', 'module', 'key']],
];

(async () => {
  const client = await MongoClient.connect(URI);
  const db = client.db(new URL(URI.replace('mongodb://', 'http://')).pathname.slice(1) || 'cmms');
  console.log(`database: ${db.databaseName}\nmode: ${CREATE ? 'CREATE where safe' : 'REPORT ONLY'}\n`);

  let missing = 0, blocked = 0, created = 0;

  for (const [coll, declared] of UNIQUE_FIELDS) {
    const fields = Array.isArray(declared) ? declared : [declared];
    const label = `${coll}.${fields.join('+')}`;

    const exists = (await db.listCollections({ name: coll }).toArray()).length > 0;
    if (!exists) { console.log(`  skip     ${label}  (collection absent)`); continue; }

    const indexes = await db.collection(coll).indexes();
    const has = indexes.some((i) => i.unique && i.key && Object.keys(i.key).join(',') === fields.join(','));
    if (has) { console.log(`  ok       ${label}  unique index present`); continue; }

    missing++;
    // Duplicates that would block the build. Null/missing values count as one key, so exclude them.
    // Each field gets its own $match clause under $and — writing them as sibling keys of one object
    // silently dropped all but the last, which is why this ran clean against collections that had
    // duplicates.
    const dups = await db.collection(coll).aggregate([
      { $match: { $and: fields.map((f) => ({ [f]: { $nin: [null, ''], $exists: true } })) } },
      { $group: { _id: Object.fromEntries(fields.map((f) => [f, `$${f}`])), n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 5 },
    ]).toArray();

    if (dups.length) {
      blocked++;
      console.log(`  BLOCKED  ${label}  MISSING, and ${dups.length}+ duplicate value(s) prevent creating it:`);
      dups.forEach((d) => console.log(`             ${JSON.stringify(d._id)} x${d.n}`));
      continue;
    }

    if (!CREATE) { console.log(`  MISSING  ${label}  (no duplicates — safe to create)`); continue; }

    await db.collection(coll).createIndex(
      Object.fromEntries(fields.map((f) => [f, 1])),
      { unique: true, name: `${fields.join('_')}_unique` },
    );
    created++;
    console.log(`  CREATED  ${label}`);
  }

  console.log(`\nmissing: ${missing}   blocked by duplicates: ${blocked}   created: ${created}`);
  if (blocked) console.log('Resolve the duplicates listed above before re-running with --create.');
  await client.close();
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
