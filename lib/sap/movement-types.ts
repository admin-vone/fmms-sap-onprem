/**
 * Goods-movement types — CONFIGURATION, never hard-coded elsewhere (PLAN §3 decision 7, RULES §12).
 *
 * No movement-type literal may appear anywhere outside this module. Each carries a confirmation
 * status, and the gate below makes an UNCONFIRMED value unusable against a live SAP system: it may
 * reach the MOCK only. Posting a wrong movement type to a client's system is not a bug you can undo
 * with a code change.
 *
 * Status of each, as of 25 Jul 2026:
 *  - GI 201  CONFIRMED in writing by TYJ (17 Jul email: mvt 201, plant SG20, sloc 5009, cost centre
 *            20811401).
 *  - GR 101  CONFIRMED empirically (24 Jul recon): read from a REAL posted document
 *            5000264698/2026 on PO 4610002790 — GoodsMovementType '101', GoodsMovementRefDocType 'B'.
 *
 * Reversal deliberately has NO movement type. The service exposes `Cancel` / `CancelItem`
 * FunctionImports which derive it themselves (PLAN §3 decision 8, confirmed by $metadata).
 * ⚠️ TYJ's annotated sheet says "We will provide reversal movement type", which conflicts with what
 * their own service exposes. Both paths stay selectable — see ReversalStrategy — so whichever turns
 * out to be their process is a config choice, not a rewrite.
 */

export type ConfirmationStatus = 'CONFIRMED' | 'UNCONFIRMED'

export interface MovementType {
  code: string
  status: ConfirmationStatus
  description: string
  /** How the confirmation was obtained — so nobody has to re-litigate it. */
  provenance: string
}

export const GOODS_ISSUE: MovementType = {
  code: '201',
  status: 'CONFIRMED',
  description: 'Goods issue to cost centre',
  provenance: 'TYJ email 17 Jul 2026: movement type 201, plant SG20, sloc 5009, cost centre 20811401',
}

export const GOODS_RECEIPT: MovementType = {
  code: '101',
  status: 'CONFIRMED',
  description: 'Goods receipt against a purchase order',
  provenance:
    'Read from posted material document 5000264698/2026 on PO 4610002790 (recon 24 Jul 2026): GoodsMovementType 101, GoodsMovementRefDocType B',
}

/** Account assignment required by movement type 201. Config, never a literal at a call site. */
export const GOODS_ISSUE_COST_CENTER = '20811401'

/** GoodsMovementRefDocType 'B' = purchase order — observed on the real GR document. */
export const REF_DOC_TYPE_PURCHASE_ORDER = 'B'

/**
 * `GoodsMovementCode` on the document HEADER — SAP's equivalent of which MIGO transaction is being
 * used. '01' = goods receipt for a purchase order, '03' = goods issue.
 *
 * ✅ **CONFIRMED empirically, 28 Jul 2026.** Both values were SAP-standard guesses — neither stated by
 * TYJ nor read back during the recon, which captured items rather than headers. The first live
 * postings against TYJ's QAS succeeded with them: material documents 5000275983/2026 and
 * 4900534088/2026 (plant SG20, storage location 5009, material 5AS13CS00001, quantity 1).
 *
 * Choosing not to gate them was right: a wrong GoodsMovementCode is rejected by SAP before anything
 * posts, so it was self-verifying and cost nothing to try.
 */
export const GOODS_MOVEMENT_CODE_ISSUE = '03'
export const GOODS_MOVEMENT_CODE_RECEIPT = '01'

export type ReversalStrategy = 'cancel' | 'reversalMovement'

/**
 * Cancellation-first (decision 8). Only switch to 'reversalMovement' if TYJ confirms that is their
 * process AND supplies the type — at which point it is added here as UNCONFIRMED until proven.
 */
export const REVERSAL_STRATEGY: ReversalStrategy = 'cancel'

export class UnconfirmedMovementTypeError extends Error {
  constructor(movementType: MovementType) {
    super(
      `Movement type ${movementType.code} (${movementType.description}) is ${movementType.status} for this flow and must not be posted to a live SAP system.`,
    )
    this.name = 'UnconfirmedMovementTypeError'
  }
}

/**
 * THE GATE. Call immediately before building any posting payload.
 *
 * `isLiveTarget` must be true for anything that is not the local mock. An UNCONFIRMED type throws
 * here rather than reaching SAP — the failure is loud, local, and before the network call.
 */
export function assertPostable(movementType: MovementType, isLiveTarget: boolean): void {
  if (isLiveTarget && movementType.status !== 'CONFIRMED') {
    throw new UnconfirmedMovementTypeError(movementType)
  }
}

/** Every movement type this integration knows about — for display and for audit. */
export function allMovementTypes(): MovementType[] {
  return [GOODS_ISSUE, GOODS_RECEIPT]
}
