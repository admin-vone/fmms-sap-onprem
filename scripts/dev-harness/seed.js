const { MongoClient } = require('/Users/karthicks/Desktop/tyjfmms/node_modules/mongodb');
const bcrypt = require('/Users/karthicks/Desktop/tyjfmms/node_modules/bcryptjs');

const uri = 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';

(async () => {
  const client = await MongoClient.connect(uri);
  const db = client.db('cmms');
  await db.dropDatabase(); // throwaway harness DB only (port 27018)
  const now = new Date();
  const hash = await bcrypt.hash('Passw0rd!123', 12);

  await db.collection('departments').insertMany([
    { name: 'Maintenance', code: 'MNT', description: 'Maintenance department', status: 'active', manager: 'Maint Admin', createdAt: now, updatedAt: now },
    { name: 'Production', code: 'PRD', description: 'Production department', status: 'active', manager: 'Prod Admin', createdAt: now, updatedAt: now },
  ]);

  await db.collection('employees').insertMany([
    { email: 'maint.admin.e2e@gmail.com', password: hash, name: 'Maint Admin', role: 'supervisor', phone: '111', department: 'Maintenance', accessLevel: 'department_admin', status: 'active', createdAt: now, updatedAt: now },
    { email: 'prod.admin.e2e@gmail.com', password: hash, name: 'Prod Admin', role: 'supervisor', phone: '222', department: 'Production', accessLevel: 'department_admin', status: 'active', createdAt: now, updatedAt: now },
    { email: 'normal.e2e@gmail.com', password: hash, name: 'Normal User', role: 'technician', phone: '333', department: 'Production', accessLevel: 'normal_user', status: 'active', createdAt: now, updatedAt: now },
  ]);

  const partBase = { unitPrice: 10, supplier: 'Acme Supplies', linkedAssets: [], departmentsServed: [], status: 'active', isStockItem: true, createdAt: now, updatedAt: now };
  await db.collection('parts').insertMany([
    // happy path: same materialCode exists in BOTH departments
    { ...partBase, partNumber: 'PT-M-001', name: 'Hydraulic Seal', sku: 'SKU-M-001', materialCode: 'MAT-SEAL-01', category: 'Seals', department: 'Maintenance', quantity: 50, minStockLevel: 5, location: 'Maintenance Store A', departmentsServed: ['Maintenance'] },
    { ...partBase, partNumber: 'PT-P-001', name: 'Hydraulic Seal', sku: 'SKU-P-001', materialCode: 'MAT-SEAL-01', category: 'Seals', department: 'Production', quantity: 20, minStockLevel: 5, location: 'Production Store B', departmentsServed: ['Production'] },
    // failure path: materialCode has NO counterpart in Production
    { ...partBase, partNumber: 'PT-M-002', name: 'Gearbox Oil', sku: 'SKU-M-002', materialCode: 'MAT-OIL-77', category: 'Lubricants', department: 'Maintenance', quantity: 30, minStockLevel: 3, location: 'Maintenance Store A', departmentsServed: ['Maintenance'] },
  ]);

  await db.collection('locations').insertMany([
    { name: 'Maintenance Store A', code: 'MSA', type: 'warehouse', description: 'Maint store', department: 'Maintenance', parentLocation: '', assetCount: 0, address: 'Bldg 1', status: 'active', createdAt: now, updatedAt: now },
    { name: 'Maintenance Store A2', code: 'MSA2', type: 'warehouse', description: 'Maint store 2', department: 'Maintenance', parentLocation: '', assetCount: 0, address: 'Bldg 1', status: 'active', createdAt: now, updatedAt: now },
    { name: 'Production Store B', code: 'PSB', type: 'warehouse', description: 'Prod store', department: 'Production', parentLocation: '', assetCount: 0, address: 'Bldg 2', status: 'active', createdAt: now, updatedAt: now },
  ]);

  const counts = {};
  for (const c of ['departments', 'employees', 'parts', 'locations']) {
    counts[c] = await db.collection(c).countDocuments();
  }
  console.log('SEEDED', JSON.stringify(counts));
  await client.close();
})().catch(e => { console.error('SEED FAILED', e); process.exit(1); });
