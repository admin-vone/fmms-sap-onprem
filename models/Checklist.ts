import mongoose, { Document, Schema } from 'mongoose';
import { CHECKLIST_MAX_TEXT, CHECKLIST_MODULES, type ChecklistModule } from '@/lib/constants/checklists';

/**
 * One reusable checklist line, shared by everyone in a department.
 *
 * The maintenance and safety schedule forms make people retype the same lines on every schedule.
 * This is the library they pick from instead; anything still typed by hand is harvested here when
 * the schedule saves, so it fills itself from real use rather than needing to be seeded.
 *
 * Pools are separate per module on purpose — a safety line carries a risk level that means nothing
 * in a maintenance checklist, and mixing them makes both pickers longer for no benefit.
 */
export interface IChecklist extends Document {
  text: string;
  key: string;
  module: ChecklistModule;
  department: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ChecklistSchema = new Schema<IChecklist>({
  text: {
    type: String,
    required: [true, 'Checklist text is required'],
    trim: true,
    // Matches the cap both consuming models already enforce on an item description
    // (SafetyInspectionSchedule + MaintenanceSchedule), so nothing can be picked that they reject.
    maxlength: [CHECKLIST_MAX_TEXT, `Checklist text cannot exceed ${CHECKLIST_MAX_TEXT} characters`],
  },
  // The dedupe key: `text` lowercased. A separate field rather than a case-insensitive collation
  // index, because `lowercase: true` normalises on every write for free, while collation has to be
  // repeated on each individual upsert operation to be honoured.
  key: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },
  module: {
    type: String,
    required: true,
    enum: {
      values: [...CHECKLIST_MODULES],
      message: `Module must be one of: ${CHECKLIST_MODULES.join(', ')}`,
    },
    index: true,
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true,
    index: true,
  },
  createdBy: {
    type: String,
    trim: true,
  },
}, {
  timestamps: true,
  collection: 'checklists',
});

// Mongo owns the dedupe — there is no read-then-write check anywhere in the code. A repeat harvest
// is a no-op upsert, and an explicit rename to an existing line surfaces as 11000, which withAuth
// already maps to 409.
ChecklistSchema.index({ department: 1, module: 1, key: 1 }, { unique: true });

ChecklistSchema.set('toJSON', {
  transform: function(doc: any, ret: any) {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Checklist = mongoose.models.Checklist || mongoose.model<IChecklist>('Checklist', ChecklistSchema);

export default Checklist;
