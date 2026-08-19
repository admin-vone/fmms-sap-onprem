#!/usr/bin/env bash
# ============================================================================
# SAP QAS read-only reconnaissance — FMMS <-> SAP demo handshake, Session 1.
# Run ON TYJ's FMMS SERVER (over SSH), while connected to the FortiClient VPN.
#
# READ-ONLY. It fetches $metadata, service documents, sample rows, stock for the
# POC materials, the already-posted receipts on the two test POs, and tests the
# CSRF write-handshake. It POSTS NOTHING to SAP. Nothing in SAP changes.
#
# Rules honoured (docs/sap-integration/RULES.md):
#   §11/§17  no writes this session; writes are a later, TYJ-aware session
#   §12/RISKS§2  ONE auth call as a gate, then abort on failure — the service
#                user cannot be locked by this script
#   §16      credentials come from a hidden prompt; never written to disk, shell
#            history, or the output files; unset at the end
#   Never uses `curl -v` on an authenticated call (that would print the Basic-auth header).
# ============================================================================
set -u

BASE_HOST="tyjs4qapp01.tyjfood.com:8000"
BASE_IP="10.10.240.23:8000"
STOCK="/sap/opu/odata/sap/API_MATERIAL_STOCK_SRV"
PROD="/sap/opu/odata/sap/API_PRODUCT_SRV"
MATDOC="/sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV"

OUT="sap-recon-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
exec > >(tee -a "$OUT/00-session.log") 2>&1

echo "=== SAP recon (READ-ONLY) $(date) ==="

# ---- 0. Reachability (NO credentials — cannot lock anything) ---------------
echo; echo "### 0. Reachability (no credentials)"
ping -c 3 10.10.240.23 || true
BASE=""
for H in "$BASE_HOST" "$BASE_IP"; do
  # NOTE: on failure curl BOTH prints 000 via -w AND exits non-zero, so `|| echo 000` would
  # append a second one ("000000") and defeat the != "000" test below. Assign, don't echo.
  code=$(curl -sS -o /dev/null -m 15 -w '%{http_code}' "http://$H$STOCK/\$metadata" 2>/dev/null) || code="000"
  echo "  http://$H  -> HTTP $code"
  [ "$code" != "000" ] && [ -z "$BASE" ] && BASE="http://$H"
done
if [ -z "$BASE" ]; then
  echo "!! SAP unreachable on :8000 from this server. Check the VPN is up and the FMMS->SAP firewall. STOP."
  exit 1
fi
echo "  using BASE=$BASE"

# ---- 1. Credentials (hidden; never stored) --------------------------------
echo; echo "### 1. SAP service-user credentials (from the 15 Jul email). Input is hidden."
read -r  -p "  SAP service user: " SAP_USER
read -rs -p "  SAP password (hidden): " SAP_PASS; echo
AUTH=(-u "$SAP_USER:$SAP_PASS")

# ---- 2. AUTH GATE — exactly ONE call; abort unless 200 (no lockout risk) ---
echo; echo "### 2. Auth gate — ONE call. Aborts on failure so the user can't be locked."
gate=$(curl -sS -o "$OUT/02-authgate.xml" -m 30 -w '%{http_code}' "${AUTH[@]}" "$BASE$STOCK/\$metadata" 2>/dev/null) || gate="000"
echo "  auth-gate HTTP $gate"
case "$gate" in
  200) echo "  credentials VALID — proceeding (further 403/404 now can't lock the user; logon is proven)";;
  401|403)
    echo "!! HTTP $gate = wrong password or no access."
    echo "!! STOP. Do NOT re-run with a guessed password — a few failed logons LOCK the SAP user."
    echo "!! Verify the exact credential with TYJ, then run once more. Send me 00-session.log."
    unset SAP_PASS SAP_USER; exit 1;;
  *)
    echo "!! Unexpected HTTP $gate (000 = timeout/network). Stopping to be safe. Send me the log."
    unset SAP_PASS SAP_USER; exit 1;;
esac

# authenticated GET to a file — no -v, never prints creds
get() { # $1=url  $2=outfile
  local code
  code=$(curl -sS -o "$OUT/$2" -m 60 -w '%{http_code}' "${AUTH[@]}" "$1" 2>/dev/null) || code="000"
  echo "  HTTP $code  $2"
}

# ---- 3. $metadata — the authoritative schema (unblocks the build) ---------
echo; echo "### 3. \$metadata (OData property names, the cancel function, header text fields)"
get "$BASE$STOCK/\$metadata"  "03-stock-metadata.xml"
get "$BASE$PROD/\$metadata"   "03-product-metadata.xml"
get "$BASE$MATDOC/\$metadata" "03-matdoc-metadata.xml"

# ---- 4. Service roots — the real entity-set names -------------------------
echo; echo "### 4. Service roots (entity-set names)"
get "$BASE$STOCK/?\$format=json"  "04-stock-root.json"
get "$BASE$PROD/?\$format=json"   "04-product-root.json"
get "$BASE$MATDOC/?\$format=json" "04-matdoc-root.json"

# ---- 5. Stock for POC materials (SG20/5009) -------------------------------
#     Entity-set guesses are best-effort; a 404 here is fine — $metadata (step 3)
#     and the root (step 4) are the truth, and give the exact set name for Session 2.
echo; echo "### 5. Stock reads (POC materials, plant SG20 / storage loc 5009)"
get "$BASE$STOCK/A_MatlStkInAcctMod?\$top=5&\$format=json" "05-stock-sample.json"
get "$BASE$STOCK/A_MatlStkInAcctMod?\$filter=Material%20eq%20'5AS00ADT0000001'&\$format=json" "05-stock-adapter.json"
get "$BASE$STOCK/A_MatlStkInAcctMod?\$filter=Material%20eq%20'5AS13CS00026'&\$format=json"    "05-stock-n95filter.json"

# ---- 6. Material master — moving price / valuation reachability ------------
echo; echo "### 6. Material master (API_PRODUCT_SRV — is moving price reachable?)"
get "$BASE$PROD/A_Product('5AS00ADT0000001')?\$format=json" "06-product-adapter.json"
get "$BASE$PROD/A_Product('5AS00ADT0000001')?\$expand=to_Valuation&\$format=json" "06-product-valuation.json"

# ---- 7. Material documents on the test POs (reveals the GR movement type) --
echo; echo "### 7. Material documents for the test POs (observe the GR movement type)"
get "$BASE$MATDOC/A_MaterialDocumentItem?\$top=5&\$format=json" "07-matdoc-sample.json"
get "$BASE$MATDOC/A_MaterialDocumentItem?\$filter=PurchaseOrder%20eq%20'4610002790'&\$format=json" "07-matdoc-po-4610002790.json"
get "$BASE$MATDOC/A_MaterialDocumentItem?\$filter=PurchaseOrder%20eq%20'4610002947'&\$format=json" "07-matdoc-po-4610002947.json"

# ---- 8. CSRF handshake (proves writes are POSSIBLE; writes nothing) --------
echo; echo "### 8. CSRF token fetch (write handshake — no data is written)"
curl -sS -o /dev/null -D "$OUT/08-csrf-headers.txt" -c "$OUT/08-sap-session-cookiejar.txt" -m 30 \
  "${AUTH[@]}" -H "x-csrf-token: fetch" "$BASE$MATDOC/" 2>/dev/null || true
tok=$(grep -i '^x-csrf-token:' "$OUT/08-csrf-headers.txt" 2>/dev/null | awk '{print $2}' | tr -d '\r')
echo "  x-csrf-token returned: $([ -n "$tok" ] && echo YES || echo 'NO — note this, writes may need a different node')"
echo "  set-cookie count:      $(grep -ic '^set-cookie:' "$OUT/08-csrf-headers.txt" 2>/dev/null || echo 0)"

# ---- 9. Container egress (optional; NO creds — 401 = reached, 000 = broken)
echo; echo "### 9. Container egress (only if the FMMS stack runs on this server)"
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^cmms-backend$'; then
  ccode=$(docker exec cmms-backend sh -c "curl -sS -o /dev/null -m 30 -w '%{http_code}' '$BASE$STOCK/\$metadata'" 2>/dev/null) || ccode="000"
  echo "  from inside cmms-backend -> HTTP $ccode   (401 = container CAN reach SAP; 000 = container DNS/egress problem to fix before go-live)"
else
  echo "  cmms-backend not running here — skipped."
fi

# ---- done ------------------------------------------------------------------
unset SAP_PASS SAP_USER
echo; echo "### DONE — package and send back:"
echo "    tar czf $OUT.tgz $OUT"
echo "  Then bring $OUT.tgz back (or paste 00-session.log + every *.xml and *.json)."
echo "  08-sap-session-cookiejar.txt is an EPHEMERAL session cookie, NOT a credential — include or omit, your call."
echo "  Nothing in these files contains the password (no request headers are captured)."
