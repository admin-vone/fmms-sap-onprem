/**
 * Mock SAP OData V2 server — DEVELOPMENT ONLY, never shipped in a Docker image.
 *
 * Shapes are copied from the REAL payloads captured from TYJ's S/4HANA QAS on 24 Jul 2026, so the
 * mock cannot drift into fiction:
 *   - the 11-part composite key on A_MatlStkInAcctMod
 *   - decimals as STRINGS, inconsistently formatted ('1' vs '2.00000')
 *   - `to_MaterialStock` as a deferred navigation
 *   - A_ProductValuation carrying MovingAveragePrice / PriceUnitQty / Currency
 *   - A_MaterialDocumentItem with GoodsMovementType 101 and PurchaseOrderItem '10' (NOT '00010')
 *
 * RULES §17: every feature must pass against this before a VPN session is spent on it.
 *
 * Usage:  node dev/sap-mock/server.js            (listens on :5051)
 * Failure modes, via env or the x-mock-mode header:
 *   ok | 401 | 500 | timeout | html | odata-error | empty | partial | slow
 *
 * Write modes (POST only):
 *   post-reject    — SAP rejects the posting with a business error; nothing is created
 *   post-timeout   — the document IS created, then the response never arrives. This is the
 *                    drop-after-post case: the client must record `unknown`, never `failed`,
 *                    and the reconcile read must then FIND the document.
 */

const http = require('http')
const { URL } = require('url')

const PORT = Number(process.env.SAP_MOCK_PORT || 5051)
const DEFAULT_MODE = process.env.SAP_MOCK_MODE || 'ok'

const BASE = `http://localhost:${PORT}`
const STOCK_SRV = '/sap/opu/odata/sap/API_MATERIAL_STOCK_SRV'
const PRODUCT_SRV = '/sap/opu/odata/sap/API_PRODUCT_SRV'
const MATDOC_SRV = '/sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV'

/** The 11 POC materials TYJ designated, with their real units and quantities. */
const POC_MATERIALS = [
  ['5AS13CS00026', 'BOX', '2.00000', '3M-5N11 N95 Particulate Filter 10pcs'],
  ['5AS00ADT0000001', 'EA', '1', '28231449 (Interface Adapter USM21A)'],
  ['5AS00KPD0000001', 'EA', '2', '28229150 (Keypad DBG60B-10)'],
  ['5AS13CS00001', 'EA', '30', 'DWF SPRAY 400 ML'],
  ['5AS13CS00002', 'EA', '50', 'GREASE SPRAY 400 ML'],
  ['5AS13CS00003', 'EA', '22', 'CLEAN E SPRAY 400 ML'],
  ['5AS13CS00004', 'EA', '15', 'WD40-MUP-412 ML'],
  ['5AS13CS00005', 'EA', '15', 'THL'],
  ['5AS13CS00006', 'EA', '1', 'Gun For PU-90 Use'],
  ['5AS13CS00007', 'EA', '2', 'Weicon Easy-Mix PU-90'],
  ['5AS13CS00008', 'PC', '30', 'CRC 5089 Brake Parts Cleaner'],
]

const PRICES = {
  '5AS00ADT0000001': ['206.10', '1'],
  '5AS13CS00001': ['12.50', '1'],
  '5AS13CS00002': ['8.75', '1'],
  '5AS13CS00026': ['45.00', '1'],
}

function stockRow([material, unit, qty], stockType = '01') {
  const keyPredicate =
    `Material='${material}',Plant='SG20',StorageLocation='5009',Batch='',Supplier='',Customer='',` +
    `WBSElementInternalID='000000000000000000000000',SDDocument='',SDDocumentItem='0',` +
    `InventorySpecialStockType='',InventoryStockType='${stockType}'`
  return {
    __metadata: {
      id: `${BASE}${STOCK_SRV}/A_MatlStkInAcctMod(${keyPredicate})`,
      uri: `${BASE}${STOCK_SRV}/A_MatlStkInAcctMod(${keyPredicate})`,
      type: 'API_MATERIAL_STOCK_SRV.A_MatlStkInAcctMod',
    },
    Material: material,
    Plant: 'SG20',
    StorageLocation: '5009',
    Batch: '',
    Supplier: '',
    Customer: '',
    WBSElementInternalID: '000000000000000000000000',
    SDDocument: '',
    SDDocumentItem: '0',
    InventorySpecialStockType: '',
    InventoryStockType: stockType,
    MaterialBaseUnit: unit,
    MatlWrhsStkQtyInMatlBaseUnit: qty,
    to_MaterialStock: {
      __deferred: { uri: `${BASE}${STOCK_SRV}/A_MatlStkInAcctMod(${keyPredicate})/to_MaterialStock` },
    },
  }
}

function allStockRows() {
  const rows = POC_MATERIALS.map((m) => stockRow(m))
  // A batch-managed row from another plant — the wider system genuinely has these, and the
  // configured filter must exclude it. If it ever shows up in FMMS, the filter is broken.
  rows.push({
    ...stockRow(['1000576-STSDURIAN', 'CTN', '0.00000']),
    Plant: 'SG90',
    StorageLocation: '5001',
    Batch: '003668',
  })
  return rows
}

function valuationRow(material) {
  const [price, unitQty] = PRICES[material] || [null, '1']
  if (price === null) return null
  return {
    __metadata: { type: 'API_PRODUCT_SRV.A_ProductValuation' },
    Product: material,
    ValuationArea: 'SG20',
    ValuationType: '',
    ValuationClass: 'SP01',
    StandardPrice: '0.00',
    PriceUnitQty: unitQty,
    InventoryValuationProcedure: 'V',
    MovingAveragePrice: price,
    Currency: 'SGD',
    BaseUnit: 'EA',
  }
}

const MATERIAL_DOCUMENT_ITEM = {
  __metadata: { type: 'API_MATERIAL_DOCUMENT_SRV.A_MaterialDocumentItem' },
  MaterialDocumentYear: '2026',
  MaterialDocument: '5000264698',
  MaterialDocumentItem: '1',
  Material: '5AS13CS00001',
  Plant: 'SG20',
  StorageLocation: '5009',
  GoodsMovementType: '101',
  GoodsMovementRefDocType: 'B',
  PurchaseOrder: '4610002790',
  PurchaseOrderItem: '10',
  QuantityInEntryUnit: '30',
  EntryUnit: 'EA',
  MaterialBaseUnit: 'EA',
  GoodsMovementIsCancelled: false,
  ReversedMaterialDocument: '',
  ReversedMaterialDocumentYear: '0000',
  MaterialDocumentItemText: '',
}

/**
 * Documents this mock has "posted", so a reconcile read can find one that a dropped
 * connection left the client unsure about. In-memory: restarting the mock is the reset.
 */
const POSTED = []
let docSequence = 5000900000

function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => resolve(data))
  })
}

/** Deep insert: header + to_MaterialDocumentItem.results[]. Mirrors the real creatable shape. */
function createMaterialDocument(payload) {
  docSequence += 1
  const doc = String(docSequence)
  const year = '2026'
  const items = (payload.to_MaterialDocumentItem?.results || []).map((item, index) => ({
    ...MATERIAL_DOCUMENT_ITEM,
    ...item,
    MaterialDocument: doc,
    MaterialDocumentYear: year,
    MaterialDocumentItem: String(index + 1),
  }))
  const header = {
    __metadata: { type: 'API_MATERIAL_DOCUMENT_SRV.A_MaterialDocumentHeader' },
    MaterialDocument: doc,
    MaterialDocumentYear: year,
    MaterialDocumentHeaderText: payload.MaterialDocumentHeaderText || '',
    ReferenceDocument: payload.ReferenceDocument || '',
    GoodsMovementCode: payload.GoodsMovementCode || '',
    to_MaterialDocumentItem: { results: items },
  }
  POSTED.push(header)
  return header
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  res.end(payload)
}

/** Very small `$filter` evaluator — enough for `eq` and `or`, which is all the client emits. */
function applyFilter(rows, filter) {
  if (!filter) return rows
  const groups = filter.split(' and ')
  return rows.filter((row) =>
    groups.every((group) => {
      const clean = group.replace(/^\(|\)$/g, '')
      const alternatives = clean.split(' or ')
      return alternatives.some((clause) => {
        const match = clause.trim().match(/^(\w+)\s+eq\s+'(.*)'$/)
        if (!match) return true
        return String(row[match[1]] ?? '') === match[2].replace(/''/g, "'")
      })
    }),
  )
}

const server = http.createServer(async (req, res) => {
  const mode = req.headers['x-mock-mode'] || DEFAULT_MODE
  const url = new URL(req.url, BASE)

  if (!req.headers.authorization) {
    return send(res, 401, { error: { message: { value: 'Missing Authorization header' } } })
  }

  switch (mode) {
    case '403':
      return send(res, 403, { error: { message: { value: 'Not authorized for this entity set' } } })
    case '401':
      return send(res, 401, { error: { message: { value: 'Logon failed' } } })
    case '500':
      return send(res, 500, { error: { message: { value: 'Internal SAP error' } } })
    case 'html':
      res.writeHead(200, { 'Content-Type': 'text/html' })
      return res.end('<html><head><title>SAP Error</title></head><body>Service not active</body></html>')
    case 'odata-error':
      return send(res, 400, { error: { message: { value: 'Posting period 001 2026 is not open' } } })
    case 'timeout':
      return // hang deliberately; the client's AbortController must fire
    case 'slow':
      await new Promise((resolve) => setTimeout(resolve, 3000))
      break
    default:
      break
  }

  // CSRF handshake — real OData writes need this, so the mock must exercise it.
  if (req.headers['x-csrf-token'] === 'fetch') {
    res.writeHead(200, {
      'x-csrf-token': 'MOCK-CSRF-TOKEN-12345',
      'Set-Cookie': 'SAP_SESSIONID_MOCK=abc; path=/',
      'Content-Type': 'application/json',
    })
    return res.end(JSON.stringify({ d: { results: [] } }))
  }

  const path = url.pathname
  const filter = url.searchParams.get('$filter')
  const top = Number(url.searchParams.get('$top') || '200')
  const skip = Number(url.searchParams.get('$skip') || '0')

  // ── Writes ──────────────────────────────────────────────────────────────────
  // Real OData rejects a write without a CSRF token, so the mock must too — otherwise the
  // handshake would look fine locally and fail only against SAP.
  if (req.method === 'POST') {
    // OData V2 forbids system query options ($format, $filter, ...) on a create/action request.
    // TYJ's Gateway rejects them with this exact message, and the mock did not — which is why a
    // `$format=json` on the POST path reached live SAP and failed every posting (28 Jul 2026).
    const systemOption = [...url.searchParams.keys()].find((key) => key.startsWith('$'))
    if (systemOption) {
      return send(res, 400, {
        error: {
          message: {
            value: 'The Data Services Request contains SystemQueryOptions that are not allowed for this Request Type',
          },
        },
      })
    }
    if (req.headers['x-csrf-token'] !== 'MOCK-CSRF-TOKEN-12345') {
      return send(res, 403, { error: { message: { value: 'CSRF token validation failed' } } }, {
        'x-csrf-token': 'Required',
      })
    }
    const raw = await readBody(req)

    if (path.startsWith(`${MATDOC_SRV}/Cancel`)) {
      const original = url.searchParams.get('MaterialDocument')?.replace(/'/g, '') || ''
      const originalYear = url.searchParams.get('MaterialDocumentYear')?.replace(/'/g, '') || '2026'
      const found = POSTED.find((d) => d.MaterialDocument === original)
      if (!found) {
        return send(res, 400, {
          error: { message: { value: `Material document ${original} does not exist` } },
        })
      }
      if (found.cancelledBy) {
        return send(res, 400, {
          error: { message: { value: `Document ${original} is already cancelled` } },
        })
      }
      const reversal = createMaterialDocument({
        MaterialDocumentHeaderText: `REV ${found.MaterialDocumentHeaderText}`,
        ReferenceDocument: original,
      })
      reversal.ReversedMaterialDocument = original
      reversal.ReversedMaterialDocumentYear = originalYear
      found.cancelledBy = reversal.MaterialDocument
      return send(res, 201, { d: reversal })
    }

    if (path.startsWith(`${MATDOC_SRV}/A_MaterialDocumentHeader`)) {
      let payload = {}
      try {
        payload = JSON.parse(raw || '{}')
      } catch {
        return send(res, 400, { error: { message: { value: 'Malformed request body' } } })
      }
      if (mode === 'post-reject') {
        return send(res, 400, {
          error: { message: { value: 'Posting period 001 2026 is not open for company code' } },
        })
      }
      const header = createMaterialDocument(payload)
      // The dangerous case: SAP committed, the client never hears back.
      if (mode === 'post-timeout') return
      return send(res, 201, { d: header })
    }

    return send(res, 404, { error: { message: { value: `No mock write route for ${path}` } } })
  }

  // Reconcile read — find a document by the reference we wrote into its header text.
  if (path.startsWith(`${MATDOC_SRV}/A_MaterialDocumentHeader`)) {
    return send(res, 200, { d: { results: applyFilter(POSTED, filter) } })
  }

  if (path.startsWith(`${STOCK_SRV}/A_MatlStkInAcctMod`)) {
    if (mode === 'empty') return send(res, 200, { d: { results: [] } })
    let rows = applyFilter(allStockRows(), filter)
    // 'partial' returns a truncated set — the mark-and-sweep guard must NOT delete on this.
    if (mode === 'partial') rows = rows.slice(0, 2)
    return send(res, 200, { d: { results: rows.slice(skip, skip + top) } })
  }

  if (path.startsWith(`${PRODUCT_SRV}/A_ProductValuation`)) {
    const rows = POC_MATERIALS.map(([m]) => valuationRow(m)).filter(Boolean)
    return send(res, 200, { d: { results: applyFilter(rows, filter) } })
  }

  if (path.startsWith(`${PRODUCT_SRV}/A_Product`)) {
    const rows = POC_MATERIALS.map(([material, , , description]) => ({
      __metadata: { type: 'API_PRODUCT_SRV.A_Product' },
      Product: material,
      BaseUnit: 'EA',
      to_Description: {
        results: [{ Product: material, Language: 'EN', ProductDescription: description }],
      },
    }))
    return send(res, 200, { d: { results: applyFilter(rows, filter) } })
  }

  if (path.startsWith(`${MATDOC_SRV}/A_MaterialDocumentItem`)) {
    const rows = applyFilter([MATERIAL_DOCUMENT_ITEM], filter)
    return send(res, 200, { d: { results: rows } })
  }

  if (path.endsWith('/$metadata')) {
    res.writeHead(200, { 'Content-Type': 'application/xml' })
    return res.end('<?xml version="1.0"?><edmx:Edmx xmlns:edmx="http://schemas.microsoft.com/ado/2007/06/edmx" Version="1.0"/>')
  }

  return send(res, 404, { error: { message: { value: `No mock route for ${path}` } } })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[sap-mock] listening on http://127.0.0.1:${PORT} (mode=${DEFAULT_MODE})`)
  console.log('[sap-mock] override per request with the x-mock-mode header')
})
