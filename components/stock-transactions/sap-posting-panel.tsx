"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Send, ShieldAlert, Undo2 } from "lucide-react";
import { apiClient } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";
import { useInvalidateStockTransactions } from "@/hooks/use-stock-transactions";

interface SapPostingPanelProps {
  transactionId: string;
  partSource?: 'fmms' | 'sap';
  sapPostStatus?: 'pending' | 'posted' | 'failed' | 'unknown' | 'skipped';
  sapMaterialDocumentNumber?: string;
  sapMaterialDocumentYear?: string;
  sapReversalStatus?: 'pending' | 'reversed' | 'failed' | 'unknown';
  sapReversalDocumentNumber?: string;
  sapReversalDocumentYear?: string;
  sapLastError?: string;
}

/**
 * The server's `SapPostOutcome`, redeclared because `lib/sap/post-transaction.ts` is
 * `import 'server-only'` — importing its type here would pull the module into the client bundle.
 */
interface SapActionOutcome {
  status?: 'pending' | 'posted' | 'failed' | 'unknown' | 'skipped';
  materialDocument?: string;
  materialDocumentYear?: string;
  message?: string;
}

/**
 * SAP posting state for one transaction, with the three operator actions.
 *
 * The wording matters as much as the buttons: `unknown` is the state where SAP may or may not hold
 * the movement, and the only safe way out is Reconcile. Retry is deliberately not offered there —
 * the server refuses it anyway (409), but a button that looks available and then fails teaches
 * people to click harder. The same rule governs the reversal half: a FAILED cancellation may be
 * retried, an `unknown` one may not.
 */
export function SapPostingPanel(props: SapPostingPanelProps) {
  const [busy, setBusy] = useState<string | null>(null);
  /*
   * The outcome the server just returned.
   *
   * The transaction feeding this panel is a frozen snapshot held in Zustand
   * (`stores/stock-transactions-store.ts:58`), copied from a list row when the dialog opened — not
   * React Query state. Invalidating the query refreshes the list underneath but can never reach
   * this open dialog, so without holding the result here every action showed a toast over an
   * unchanged panel.
   */
  const [live, setLive] = useState<Partial<SapPostingPanelProps>>({});
  const user = useAuthStore((state) => state.user);
  const invalidate = useInvalidateStockTransactions();
  const isAdmin = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin';

  const {
    transactionId,
    partSource,
    sapPostStatus,
    sapMaterialDocumentNumber,
    sapMaterialDocumentYear,
    sapReversalStatus,
    sapReversalDocumentNumber,
    sapReversalDocumentYear,
    sapLastError,
  } = { ...props, ...live };

  // Nothing to show for an ordinary FMMS transaction — this panel simply does not render.
  if (partSource !== 'sap') return null;

  const act = async (action: 'retry' | 'reconcile' | 'cancel') => {
    setBusy(action);
    try {
      const response = await apiClient.post<{ data?: SapActionOutcome }>(
        `/stock-transactions/${transactionId}/sap`,
        { action }
      );
      const outcome = response.data;
      toast.success(outcome?.message || 'Done');
      /*
       * A cancellation returns the REVERSAL document in `materialDocument`
       * (`lib/sap/post-transaction.ts:381`), not the posting. Writing it onto the posting fields
       * would overwrite the original document number, which Annexure E IT-11 requires us to keep.
       */
      setLive(action === 'cancel'
        ? {
            sapReversalStatus: outcome?.materialDocument ? 'reversed' : 'unknown',
            sapReversalDocumentNumber: outcome?.materialDocument,
            sapReversalDocumentYear: outcome?.materialDocumentYear,
            sapLastError: undefined,
          }
        : {
            sapPostStatus: outcome?.status,
            sapMaterialDocumentNumber: outcome?.materialDocument,
            sapMaterialDocumentYear: outcome?.materialDocumentYear,
            sapLastError: undefined,
          });
      await invalidate();
    } catch (error: any) {
      toast.error(error?.message || `Could not ${action}`);
      // Show SAP's refusal, but do NOT invent a status: the server already recorded the real one,
      // and a network failure here would otherwise be reported as a SAP rejection.
      setLive((current) => ({ ...current, sapLastError: error?.message }));
      await invalidate();
    } finally {
      setBusy(null);
    }
  };

  const tone: Record<string, string> = {
    posted: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100',
    failed: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100',
    unknown: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100',
    pending: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100',
    skipped: 'bg-slate-100 text-foreground dark:bg-slate-800 dark:text-slate-200',
  };

  const label: Record<string, string> = {
    posted: 'Posted to SAP',
    failed: 'Not posted',
    unknown: 'Outcome unknown',
    pending: 'Posting in progress',
    skipped: 'Not sent to SAP',
  };

  const status = sapPostStatus ?? 'skipped';
  const ambiguous = status === 'unknown' || status === 'pending';
  // Rows written before the reversal year was carried through the API have the number only.
  const reversalDocument = sapReversalDocumentYear
    ? `${sapReversalDocumentNumber}/${sapReversalDocumentYear}`
    : sapReversalDocumentNumber;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="h-5 w-5" />
          SAP
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={tone[status]}>{label[status]}</Badge>
          {sapMaterialDocumentNumber && (
            <span className="text-sm">
              Material document{' '}
              <span className="font-mono font-medium">
                {sapMaterialDocumentNumber}/{sapMaterialDocumentYear}
              </span>
            </span>
          )}
        </div>

        {sapReversalStatus === 'reversed' && sapReversalDocumentNumber && (
          <div className="text-sm">
            Cancelled in SAP — reversal document{' '}
            <span className="font-mono font-medium">{reversalDocument}</span>
          </div>
        )}

        {sapReversalStatus === 'failed' && (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <div className="space-y-3">
              <p>
                This transaction is cancelled in FMMS but the SAP document was not cancelled. The
                two systems disagree until the document is cancelled in SAP.
              </p>
              {isAdmin && (
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => act('cancel')}>
                  {busy === 'cancel' ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Undo2 className="mr-2 h-4 w-4" />
                  )}
                  Retry SAP cancellation
                </Button>
              )}
            </div>
          </div>
        )}

        {/*
          `unknown` gets no button on purpose. SAP answers a repeat cancellation with "already
          cancelled", which arrives as an ordinary rejection and would be recorded as `failed` —
          telling the operator the document was NOT cancelled when it was.
        */}
        {sapReversalStatus === 'unknown' && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              This transaction is cancelled in FMMS. Whether SAP cancelled
              {sapMaterialDocumentNumber ? ` material document ${sapMaterialDocumentNumber}/${sapMaterialDocumentYear}` : ' the document'}
              {' '}is unknown — check it in SAP. Do not cancel it again from here without checking:
              a document that was in fact cancelled would be reported back as a failure.
            </span>
          </div>
        )}

        {ambiguous && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            SAP may already hold this movement. Reconcile checks whether the document exists and
            adopts it — posting again could record the same stock movement twice.
          </div>
        )}

        {sapLastError && (
          <p className="text-sm text-muted-foreground break-words">{sapLastError}</p>
        )}

        {isAdmin && (status === 'failed' || ambiguous) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {ambiguous && (
              <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => act('reconcile')}>
                {busy === 'reconcile' ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Reconcile with SAP
              </Button>
            )}
            {status === 'failed' && (
              <Button size="sm" disabled={busy !== null} onClick={() => act('retry')}>
                {busy === 'retry' ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-2 h-4 w-4" />
                )}
                Retry posting
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
