// P5/P6 scoping harness seed. Extends scripts/dev-harness/seed.js with cross-department
// rows in every module that has a department-scoping rule, so the golden differ can prove
// that a Maintenance user never sees a Production row (and vice versa) before AND after
// the withAuth migration.
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const { MongoClient, ObjectId } = require(ROOT + '/node_modules/mongodb');
const bcrypt = require(ROOT + '/node_modules/bcryptjs');

const uri = 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';

(async () => {
  const client = await MongoClient.connect(uri);
  const db = client.db('cmms');
  await db.dropDatabase(); // throwaway harness DB only (port 27018)
  const now = new Date();
  const hash = await bcrypt.hash('Passw0rd!123', 12);

  const depts = await db.collection('departments').insertMany([
    { name: 'Maintenance', code: 'MNT', description: 'Maintenance department', status: 'active', manager: 'Maint Admin', employeeCount: 0, createdAt: now, updatedAt: now },
    { name: 'Production', code: 'PRD', description: 'Production department', status: 'active', manager: 'Prod Admin', employeeCount: 0, createdAt: now, updatedAt: now },
  ]);

  const emp = await db.collection('employees').insertMany([
    { email: 'super.e2e@gmail.com',       password: hash, name: 'Super Admin', role: 'admin',      phone: '000', department: 'Maintenance', accessLevel: 'super_admin',      status: 'active', createdAt: now, updatedAt: now },
    { email: 'maint.admin.e2e@gmail.com', password: hash, name: 'Maint Admin', role: 'supervisor', phone: '111', department: 'Maintenance', accessLevel: 'department_admin', status: 'active', createdAt: now, updatedAt: now },
    { email: 'prod.admin.e2e@gmail.com',  password: hash, name: 'Prod Admin',  role: 'supervisor', phone: '222', department: 'Production',  accessLevel: 'department_admin', status: 'active', createdAt: now, updatedAt: now },
    { email: 'normal.e2e@gmail.com',      password: hash, name: 'Normal User', role: 'technician', phone: '333', department: 'Production',  accessLevel: 'normal_user',      status: 'active', createdAt: now, updatedAt: now },
  ]);
  const maintAdminId = emp.insertedIds[1].toString();
  const prodAdminId = emp.insertedIds[2].toString();

  const partBase = { unitPrice: 10, supplier: 'Acme Supplies', linkedAssets: [], departmentsServed: [], status: 'active', isStockItem: true, createdAt: now, updatedAt: now };
  await db.collection('parts').insertMany([
    { ...partBase, partNumber: 'PT-M-001', name: 'Hydraulic Seal', sku: 'SKU-M-001', materialCode: 'MAT-SEAL-01', category: 'Seals', department: 'Maintenance', quantity: 50, minStockLevel: 5, location: 'Maintenance Store A', departmentsServed: ['Maintenance'] },
    { ...partBase, partNumber: 'PT-P-001', name: 'Hydraulic Seal', sku: 'SKU-P-001', materialCode: 'MAT-SEAL-01', category: 'Seals', department: 'Production',  quantity: 20, minStockLevel: 5, location: 'Production Store B',  departmentsServed: ['Production'] },
    { ...partBase, partNumber: 'PT-M-002', name: 'Gearbox Oil',    sku: 'SKU-M-002', materialCode: 'MAT-OIL-77',  category: 'Lubricants', department: 'Maintenance', quantity: 30, minStockLevel: 3, location: 'Maintenance Store A', departmentsServed: ['Maintenance'] },
  ]);

  await db.collection('locations').insertMany([
    { name: 'Maintenance Store A', code: 'MSA', type: 'warehouse', description: 'Maint store', department: 'Maintenance', parentLocation: '', assetCount: 0, address: 'Bldg 1', status: 'active', createdAt: now, updatedAt: now },
    { name: 'Production Store B',  code: 'PSB', type: 'warehouse', description: 'Prod store',  department: 'Production',  parentLocation: '', assetCount: 0, address: 'Bldg 2', status: 'active', createdAt: now, updatedAt: now },
  ]);

  const assetBase = { statusText: 'Online', condition: 'good', purchasePrice: 1000, costPrice: 1000, purchaseDate: now, commissioningDate: now, createdAt: now, updatedAt: now };
  await db.collection('assets').insertMany([
    { ...assetBase, assetName: 'ASSET-MAINT-1', name: 'ASSET-MAINT-1', serialNumber: 'SN-M-1', rfid: 'RF-M-1', category: 'Equipment', categoryName: 'Equipment', type: 'Equipment', department: 'Maintenance', location: 'Maintenance Store A', status: 'operational', partsBOM: [] },
    { ...assetBase, assetName: 'ASSET-PROD-1',  name: 'ASSET-PROD-1',  serialNumber: 'SN-P-1', rfid: 'RF-P-1', category: 'Equipment', categoryName: 'Equipment', type: 'Equipment', department: 'Production',  location: 'Production Store B',  status: 'operational', partsBOM: [] },
  ]);

  const tk = { priority: 'medium', status: 'open', loggedDateTime: now, createdAt: now, updatedAt: now, reportType: {}, assignedDepartments: [], assignedUsers: [], activityLog: [] };
  // ⚠️ The app stores the heading as `title` (app/api/tickets/route.ts:281) and the list maps it
  // back out as `subject` (:153). Seeding `subject` produced a document the app never creates, so
  // the ticket report showed "Subject: undefined" and looked like a product bug. Write `title`.
  await db.collection('tickets').insertMany([
    { ...tk, ticketId: 'TKT-M-1', title: 'TICKET-MAINT-1', description: 'maint ticket', department: 'Maintenance', loggedBy: 'Maint Admin', company: 'TYJ', area: 'A' },
    { ...tk, ticketId: 'TKT-P-1', title: 'TICKET-PROD-1',  description: 'prod ticket',  department: 'Production',  loggedBy: 'Prod Admin',  company: 'TYJ', area: 'B' },
  ]);

  const ms = { frequency: 'monthly', startDate: now, nextDueDate: now, priority: 'medium', status: 'active', isActive: true, createdAt: now, updatedAt: now, parts: [] };
  await db.collection('maintenanceschedules').insertMany([
    { ...ms, title: 'SCHED-MAINT-1', assetName: 'ASSET-MAINT-1', assetTag: 'SN-M-1', department: 'Maintenance', assignedTechnician: 'Maint Admin', location: 'Maintenance Store A' },
    { ...ms, title: 'SCHED-PROD-1',  assetName: 'ASSET-PROD-1',  assetTag: 'SN-P-1', department: 'Production',  assignedTechnician: 'Prod Admin',  location: 'Production Store B' },
  ]);

  // assetId and attendedByName are `required` in the model; the raw driver skips validation, and the
  // page renders `activity.assetId.slice(-6)` unguarded — omit it and the page throws on first render.
  const dla = { area: 'A', status: 'open', priority: 'medium', date: now, time: '10:00', createdAt: now, updatedAt: now, attendedByName: 'Maint Admin', commentsOrSolution: 'c', assetId: '6a55154479ee46a0d9206a99' };
  // ⚠️ This collection's department fields are `departmentId` + `departmentName` — there is NO
  // `department` field on the model (`server/src/models/DailyLogActivity.ts:8-9`, both required).
  // The raw driver skips validation, so seeding only `department` produced rows no API call could
  // ever create, and the controller's department check (which reads `departmentName`) then denied
  // the owning department's own admin. Seed what the model actually declares.
  // ⚠️ NO `department` field on purpose. The model declares `departmentId` + `departmentName` and
  // nothing else (`server/src/models/DailyLogActivity.ts:41-49`), and Mongoose's default
  // `strict: true` strips anything else on save — so a row created through the API can NEVER carry
  // `department`. Seeding it via the raw driver produced rows the app cannot make, and that MASKED a
  // real bug: `dailyLogActivityController` filters on `department`, which matches zero real
  // documents. With the phantom field present the harness scored that dead filter as working.
  await db.collection('dailylogactivities').insertMany([
    { ...dla, assetName: 'ASSET-MAINT-1', departmentId: depts.insertedIds[0].toString(), departmentName: 'Maintenance', createdBy: maintAdminId, createdByName: 'Maint Admin', natureOfProblem: 'DLA-MAINT-1' },
    { ...dla, assetName: 'ASSET-PROD-1',  departmentId: depts.insertedIds[1].toString(), departmentName: 'Production',  createdBy: prodAdminId,  createdByName: 'Prod Admin',  natureOfProblem: 'DLA-PROD-1' },
  ]);

  const sis = { frequency: 'monthly', startDate: now, nextDueDate: now, priority: 'medium', status: 'active', isActive: true, createdAt: now, updatedAt: now, checklistCategories: [], safetyStandards: [] };
  const sisIns = await db.collection('safetyinspectionschedules').insertMany([
    { ...sis, title: 'SAFETY-MAINT-1', assetName: 'ASSET-MAINT-1', assetTag: 'SN-M-1', department: 'Maintenance', assignedInspector: 'Maint Admin', location: 'Maintenance Store A' },
    { ...sis, title: 'SAFETY-PROD-1',  assetName: 'ASSET-PROD-1',  assetTag: 'SN-P-1', department: 'Production',  assignedInspector: 'Prod Admin',  location: 'Production Store B' },
  ]);

  await db.collection('shiftdetails').insertMany([
    { employeeId: 1, employeeName: 'Maint Admin', email: 'maint.admin.e2e@gmail.com', phone: '111', department: 'Maintenance', role: 'supervisor', shiftType: 'day', shiftStartTime: '08:00', shiftEndTime: '17:00', workDays: ['Monday'], supervisor: 'x', location: 'Maintenance Store A', status: 'active', joinDate: now, createdAt: now, updatedAt: now },
    { employeeId: 2, employeeName: 'Prod Admin',  email: 'prod.admin.e2e@gmail.com',  phone: '222', department: 'Production',  role: 'supervisor', shiftType: 'day', shiftStartTime: '08:00', shiftEndTime: '17:00', workDays: ['Monday'], supervisor: 'x', location: 'Production Store B',  status: 'active', joinDate: now, createdAt: now, updatedAt: now },
  ]);

  const mm = { status: 'published', createdAt: now, updatedAt: now, attendees: [], actionItems: [], tags: [] };
  await db.collection('meetingminutes').insertMany([
    { ...mm, title: 'MOM-MAINT-1', department: 'Maintenance', meetingDateTime: now, purpose: 'p', minutes: 'm', createdBy: maintAdminId, createdByName: 'Maint Admin' },
    { ...mm, title: 'MOM-PROD-1',  department: 'Production',  meetingDateTime: now, purpose: 'p', minutes: 'm', createdBy: prodAdminId,  createdByName: 'Prod Admin' },
  ]);

  const nb = { type: 'announcement', priority: 'medium', isActive: true, isPublished: true, publishedAt: now, createdAt: now, updatedAt: now, tags: [], viewedBy: [], targetAudience: 'department' };
  await db.collection('noticeboards').insertMany([
    { ...nb, title: 'NOTICE-MAINT-1', content: 'c', department: 'Maintenance', createdBy: maintAdminId, createdByName: 'Maint Admin' },
    { ...nb, title: 'NOTICE-PROD-1',  content: 'c', department: 'Production',  createdBy: prodAdminId,  createdByName: 'Prod Admin' },
  ]);

  const st = { status: 'pending', transactionDate: now, createdAt: now, updatedAt: now, items: [], totalItems: 0, totalQuantity: 0, totalAmount: 0, createdByName: 'x' };
  await db.collection('stocktransactions').insertMany([
    { ...st, transactionNumber: 'ST-M-0001', transactionType: 'receipt', description: 'STOCK-MAINT-1 receipt', department: 'Maintenance', createdBy: maintAdminId, referenceNumber: 'R1' },
    { ...st, transactionNumber: 'ST-P-0001', transactionType: 'receipt', description: 'STOCK-PROD-1 receipt',  department: 'Production',  createdBy: prodAdminId,  referenceNumber: 'R2' },
  ]);


  const mr = { status: 'completed', completedDate: now, createdAt: now, updatedAt: now, technician: 'x', partsStatus: [], generalNotes: 'n', overallCondition: 'good' };
  await db.collection('maintenancerecords').insertMany([
    { ...mr, assetName: 'ASSET-MAINT-1', assetTag: 'SN-M-1', department: 'Maintenance', technician: 'Maint Admin', notes: 'MREC-MAINT-1' },
    { ...mr, assetName: 'ASSET-PROD-1',  assetTag: 'SN-P-1', department: 'Production',  technician: 'Prod Admin',  notes: 'MREC-PROD-1' },
  ]);

  // actualDuration is `required` in the model; the raw driver skips validation, and the record table
  // renders `record.actualDuration.toFixed(1)` unguarded — omit it and the page throws.
  const sir = { status: 'completed', completedDate: now, createdAt: now, updatedAt: now, complianceStatus: 'compliant', categoryResults: [], violations: [], overallComplianceScore: 100, actualDuration: 1.5, startTime: '09:00', endTime: '10:30' };
  // ⚠️ These used to carry a `department` field the model does NOT declare, and NO `scheduleId`
  // (which the model requires, SafetyInspectionRecord.ts:225). That is a row no API call could
  // create — and it actively misled: the old, broken `filter.department` MATCHED these fixtures,
  // so a department-scoping bug looked like working code. A record belongs to a department through
  // its SCHEDULE, so link them the way the app does.
  await db.collection('safetyinspectionrecords').insertMany([
    { ...sir, scheduleId: String(sisIns.insertedIds[0]), assetName: 'ASSET-MAINT-1', inspector: 'Maint Admin', notes: 'SREC-MAINT-1' },
    { ...sir, scheduleId: String(sisIns.insertedIds[1]), assetName: 'ASSET-PROD-1',  inspector: 'Prod Admin',  notes: 'SREC-PROD-1' },
  ]);

  const counts = {};
  for (const c of ['departments','employees','parts','locations','assets','tickets','maintenanceschedules','dailylogactivities','safetyinspectionschedules','shiftdetails','meetingminutes','noticeboards','stocktransactions','maintenancerecords','safetyinspectionrecords']) {
    counts[c] = await db.collection(c).countDocuments();
  }
  console.log('SEEDED', JSON.stringify(counts, null, 0));
  await client.close();
})().catch(e => { console.error('SEED FAILED', e); process.exit(1); });
