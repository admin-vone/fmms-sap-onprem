/**
 * SAP integration configuration — SERVER ONLY.
 *
 * Every value here comes from server-side env. Nothing is `NEXT_PUBLIC_*`, nothing is hardcoded,
 * and there is NO credential fallback (RULES §16, PLAYBOOK §5): a missing credential fails closed
 * rather than silently connecting as somebody else.
 *
 * The feature flag is read at RUNTIME, not baked at build time, so the module can be disabled on
 * TYJ's server by editing .env and restarting the container — no rebuild, no new image.
 */

import 'server-only'

export interface SapCredentials {
  username: string
  password: string
}

export interface SapConfig {
  enabled: boolean
  baseUrl: string
  credentials: SapCredentials
  /** OData service paths, relative to baseUrl. */
  services: {
    stock: string
    product: string
    materialDocument: string
  }
  /** What the sync fetches. TYJ instructed "use API Filter" — never pull the whole catalogue. */
  scope: {
    plant: string
    storageLocations: string[]
  }
  /** SAP storage location -> FMMS department. TYJ supplies the real map AFTER the POC. */
  storageLocationDepartments: Record<string, string>
  /** Identifies which SAP system a mirrored row came from, so QAS can never be mistaken for prod. */
  sourceSystem: string
  timing: {
    /** A quiet sandbox app-server can be slow on its first call (RISKS §1). */
    firstCallTimeoutMs: number
    /** TYJ: "same network less than 5ms" — steady-state can be far tighter. */
    timeoutMs: number
    maxConcurrent: number
    minSpacingMs: number
  }
  sync: {
    ttlSeconds: number
    pageSize: number
    maxPages: number
    fetchDescriptions: boolean
  }
}

class SapConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SapConfigError'
  }
}

function readInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new SapConfigError(`${name} must be an integer between ${min} and ${max}, got "${raw}"`)
  }
  return parsed
}

function parseList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw) return fallback
  const items = raw.split(',').map((s) => s.trim()).filter(Boolean)
  return items.length > 0 ? items : fallback
}

/**
 * `5009:ASRS,5011:Maintenance` -> { '5009': 'ASRS', ... }
 * Config, not code: when TYJ supplies the real mapping post-POC it is an env edit.
 */
function parseDepartmentMap(raw: string | undefined): Record<string, string> {
  const map: Record<string, string> = {}
  if (!raw) return map
  for (const pair of raw.split(',')) {
    const [sloc, department] = pair.split(':').map((s) => s.trim())
    if (sloc && department) map[sloc] = department
  }
  return map
}

export function isSapEnabled(): boolean {
  return process.env.SAP_INTEGRATION_ENABLED === 'true'
}

/**
 * Build the config, or throw. Call ONLY after isSapEnabled() — with the flag off the module must
 * never demand credentials, or a stock FMMS deployment could not boot.
 */
export function getSapConfig(): SapConfig {
  if (!isSapEnabled()) {
    throw new SapConfigError('SAP integration is disabled (SAP_INTEGRATION_ENABLED is not "true")')
  }

  const baseUrl = process.env.SAP_BASE_URL?.trim()
  const username = process.env.SAP_USERNAME?.trim()
  const password = process.env.SAP_PASSWORD

  // Fail closed. No defaults, no "|| localhost", no demo credentials.
  if (!baseUrl) throw new SapConfigError('SAP_BASE_URL is required when SAP integration is enabled')
  if (!username) throw new SapConfigError('SAP_USERNAME is required when SAP integration is enabled')
  if (!password) throw new SapConfigError('SAP_PASSWORD is required when SAP integration is enabled')

  let parsedUrl: URL
  try {
    parsedUrl = new URL(baseUrl)
  } catch {
    throw new SapConfigError(`SAP_BASE_URL is not a valid URL: "${baseUrl}"`)
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new SapConfigError(`SAP_BASE_URL must be http or https, got "${parsedUrl.protocol}"`)
  }

  return {
    enabled: true,
    baseUrl: baseUrl.replace(/\/+$/, ''),
    credentials: { username, password },
    services: {
      stock: process.env.SAP_SERVICE_STOCK?.trim() || '/sap/opu/odata/sap/API_MATERIAL_STOCK_SRV',
      product: process.env.SAP_SERVICE_PRODUCT?.trim() || '/sap/opu/odata/sap/API_PRODUCT_SRV',
      materialDocument:
        process.env.SAP_SERVICE_MATERIAL_DOCUMENT?.trim() ||
        '/sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV',
    },
    scope: {
      plant: process.env.SAP_STOCK_PLANT?.trim() || 'SG20',
      storageLocations: parseList(process.env.SAP_STOCK_STORAGE_LOCATIONS, ['5009']),
    },
    storageLocationDepartments: parseDepartmentMap(
      process.env.SAP_SLOC_DEPARTMENT_MAP || '5009:ASRS',
    ),
    sourceSystem: process.env.SAP_SOURCE_SYSTEM?.trim() || 'S4Q-200',
    timing: {
      firstCallTimeoutMs: readInt('SAP_FIRST_CALL_TIMEOUT_MS', 30_000, 1_000, 120_000),
      timeoutMs: readInt('SAP_TIMEOUT_MS', 15_000, 1_000, 120_000),
      maxConcurrent: readInt('SAP_MAX_CONCURRENT', 2, 1, 8),
      minSpacingMs: readInt('SAP_MIN_SPACING_MS', 200, 0, 5_000),
    },
    sync: {
      ttlSeconds: readInt('SAP_STOCK_TTL_SECONDS', 300, 30, 86_400),
      pageSize: readInt('SAP_SYNC_PAGE_SIZE', 200, 1, 1_000),
      maxPages: readInt('SAP_SYNC_MAX_PAGES', 50, 1, 500),
      // Descriptions need $expand=to_Description, which is UNVERIFIED against TYJ's system
      // (Session 1 never captured it). On by default with a graceful fallback to the material code.
      fetchDescriptions: process.env.SAP_FETCH_DESCRIPTIONS !== 'false',
    },
  }
}

/** Department for a storage location, or undefined until TYJ supplies the real mapping. */
export function departmentForStorageLocation(
  config: SapConfig,
  storageLocation: string,
): string | undefined {
  return config.storageLocationDepartments[storageLocation]
}
