import mongoose from 'mongoose'

/**
 * Canonical ShiftDetail model.
 *
 * This schema was previously re-declared inline, byte-identically, in four route files
 * (`app/api/shift-details/{route,[id]/route,employee/[identifier]/route,stats/route}.ts`).
 * Mongoose's model registry is global per process, so a schema declared inside a route file
 * defines the persistence contract for the whole Node process — whichever route the process
 * happens to serve first wins. Declare models here, never under `app/`.
 */
const ShiftDetailSchema = new mongoose.Schema({
  employeeId: { type: String, required: true },
  employeeName: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  department: { type: String, required: true },
  role: { type: String, default: 'Employee' },
  status: { type: String, default: 'active' },
  supervisor: { type: String, default: '' },
  shiftType: { type: String, required: true },
  shiftStartTime: { type: String, required: true },
  shiftEndTime: { type: String, required: true },
  // Capitalised day names are the canonical form, matching the Express model
  // (`server/src/models/ShiftDetail.ts`) and the WORK_DAYS constant the form writes
  // (`app/shift-details/page.tsx`). This tier declared a bare String array, so the casing contract
  // existed on only one side of a two-tier app — which is why the calendar's day comparison could
  // silently disagree with stored data and render no shifts at all.
  workDays: [{
    type: String,
    enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  }],
  location: { type: String, default: 'Not assigned' },
  joinDate: { type: String },
  avatar: { type: String, default: '/placeholder-user.jpg' },
  effectiveDate: { type: String },
  createdAt: { type: String, default: () => new Date().toISOString() },
  updatedAt: { type: String, default: () => new Date().toISOString() }
}, {
  collection: 'shiftdetails' // Explicitly specify collection name
})

const ShiftDetail = (mongoose.models.ShiftDetail ||
  mongoose.model('ShiftDetail', ShiftDetailSchema)) as mongoose.Model<any>

export default ShiftDetail
