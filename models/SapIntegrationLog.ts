import mongoose, { Document, Schema } from 'mongoose';

/**
 * Every SAP interaction, sanitised (RULES §15).
 *
 * Credentials and the Authorization header NEVER reach this collection — the writer strips them and
 * bodies are truncated. Correlation id ties a row to the FMMS transaction that caused it, which is
 * what makes an `unknown` posting outcome resolvable later.
 *
 * Unlike the stock mirror, this collection DOES carry a TTL index: it is an audit trail with a
 * retention policy, not a cache we must be able to serve from during an outage.
 */
export interface ISapIntegrationLog extends Document {
  correlationId: string;
  direction: 'outbound' | 'inbound';
  operation: string;
  endpoint: string;
  httpStatus: number | null;
  ok: boolean;
  durationMs: number;
  errorKind: string | null;
  errorMessage: string | null;
  requestSummary: string | null;
  responseSummary: string | null;
  createdAt: Date;
}

// Clamped to a sane window. `Number.isFinite(0)` is true, so an unclamped 0 would produce
// `expireAfterSeconds: 0` — a TTL that expires each document at its own createdAt, silently
// deleting the compliance audit trail as fast as it is written.
function readRetentionDays(): number {
  const parsed = Number.parseInt(process.env.SAP_LOG_RETENTION_DAYS || '90', 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
    if (process.env.SAP_LOG_RETENTION_DAYS) {
      console.error(
        `[sap] SAP_LOG_RETENTION_DAYS must be between 1 and 3650; got "${process.env.SAP_LOG_RETENTION_DAYS}". Using 90.`,
      );
    }
    return 90;
  }
  return parsed;
}

const RETENTION_SECONDS = readRetentionDays() * 24 * 60 * 60;

const SapIntegrationLogSchema = new Schema<ISapIntegrationLog>(
  {
    correlationId: { type: String, required: true, index: true },
    direction: { type: String, enum: ['outbound', 'inbound'], required: true },
    operation: { type: String, required: true },
    endpoint: { type: String, required: true },
    httpStatus: { type: Number, default: null },
    ok: { type: Boolean, required: true },
    durationMs: { type: Number, default: 0 },
    errorKind: { type: String, default: null },
    errorMessage: { type: String, default: null },
    requestSummary: { type: String, default: null },
    responseSummary: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'sap_integration_log' },
);

// No separate {createdAt:-1}: a single-field index is traversable in both directions, so the
// TTL index below already serves descending sorts. A second one is pure write cost.
// ⚠️ expireAfterSeconds is fixed when the index is CREATED. Changing SAP_LOG_RETENTION_DAYS later
// makes createIndex fail with IndexOptionsConflict, which Mongoose logs and swallows — so the
// retention silently stays at whatever the first deployment used. Changing it needs a collMod.
SapIntegrationLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

export default (mongoose.models.SapIntegrationLog as mongoose.Model<ISapIntegrationLog>) ||
  mongoose.model<ISapIntegrationLog>('SapIntegrationLog', SapIntegrationLogSchema);
