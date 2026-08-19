import mongoose, { Document, Schema } from 'mongoose';

/**
 * One document per sync scope (plant + storage locations). This is what the UI reads to render
 * "synced 3 minutes ago", the staleness banner and the circuit state, and what the read path uses
 * to decide whether a background refresh is due.
 */
export interface ISapSyncState extends Document {
  scopeKey: string;
  plant: string;
  storageLocations: string[];

  lastRunId: string | null;
  lastStartedAt: Date | null;
  lastFinishedAt: Date | null;
  lastStatus: 'success' | 'partial' | 'failed' | null;

  rowsFetched: number;
  rowsUpserted: number;
  rowsSwept: number;
  pagesFetched: number;
  truncated: boolean;
  descriptionsResolved: number;
  durationMs: number;
  lastError: string | null;
}

const SapSyncStateSchema = new Schema<ISapSyncState>(
  {
    scopeKey: { type: String, required: true, unique: true, index: true },
    plant: { type: String, required: true },
    storageLocations: { type: [String], default: [] },

    lastRunId: { type: String, default: null },
    lastStartedAt: { type: Date, default: null },
    lastFinishedAt: { type: Date, default: null },
    lastStatus: { type: String, enum: ['success', 'partial', 'failed', null], default: null },

    rowsFetched: { type: Number, default: 0 },
    rowsUpserted: { type: Number, default: 0 },
    rowsSwept: { type: Number, default: 0 },
    pagesFetched: { type: Number, default: 0 },
    truncated: { type: Boolean, default: false },
    descriptionsResolved: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    lastError: { type: String, default: null },
  },
  { timestamps: true, collection: 'sap_sync_state' },
);

export default (mongoose.models.SapSyncState as mongoose.Model<ISapSyncState>) ||
  mongoose.model<ISapSyncState>('SapSyncState', SapSyncStateSchema);
