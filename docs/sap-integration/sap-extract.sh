#!/usr/bin/env bash
# ============================================================================
# Session-1 follow-up: package the recon output AND print a compact digest of
# the answers, so the findings survive even if the file transfer is awkward.
#
# Run it on TYJ's FMMS server, in the SAME directory that holds sap-recon-*/
#   bash sap-extract.sh
#
# READ-ONLY: it only reads the files sap-recon.sh already captured. It makes no
# network calls, needs no credentials, and touches nothing in SAP.
# ============================================================================
set -u

# Pick the run to digest. An aborted run (e.g. a 401 at the auth gate) leaves a folder with
# only 2 files, so "first alphabetically" is the WRONG choice — it silently digests a failed
# attempt (this happened 24 Jul). Choose the run with the MOST files, i.e. the most complete
# one, and show every candidate. An explicit folder name as $1 always wins.
DIR=""
if [ $# -ge 1 ]; then
  DIR="${1%/}"
  if [ ! -d "$DIR" ]; then echo "!! '$DIR' is not a directory here."; exit 1; fi
  echo "=== using $DIR (explicitly given) ==="
else
  echo "=== recon folders found here ==="
  bestn=-1
  for d in sap-recon-*/; do
    [ -d "$d" ] || continue
    d="${d%/}"
    n=$(ls -1 "$d" 2>/dev/null | wc -l | tr -d ' ')
    note=""
    [ "$n" -le 3 ] && note="   <-- looks like an ABORTED run (auth gate failed?)"
    printf "  %-32s %2s files%s\n" "$d" "$n" "$note"
    if [ "$n" -gt "$bestn" ]; then bestn="$n"; DIR="$d"; fi
  done
  if [ -z "$DIR" ]; then
    echo "!! No sap-recon-* folder here. cd to the directory where you ran sap-recon.sh."
    exit 1
  fi
  echo "=== using $DIR (most complete: $bestn files) ==="
  if [ "$bestn" -lt 10 ]; then
    echo "!! WARNING: only $bestn files — this run did not complete. Re-run sap-recon.sh,"
    echo "!!          or pass the right folder explicitly:  bash sap-extract.sh <folder>"
  fi
fi

# ---- 1. Package it (correct command, no placeholders) ----------------------
tar czf "$DIR.tgz" "$DIR" && echo "packaged: $DIR.tgz  ($(du -h "$DIR.tgz" | cut -f1))"
echo
echo "--- file sizes ---"
ls -lh "$DIR" | awk 'NR>1 {printf "  %6s  %s\n", $5, $9}'

# ---- 2. Digest ------------------------------------------------------------
DIGEST="$DIR-digest.txt"
{
echo "=========== SAP SESSION-1 DIGEST ==========="
python3 - "$DIR" <<'PY'
import json, os, sys, re
import xml.etree.ElementTree as ET
d = sys.argv[1]

def load(name):
    p = os.path.join(d, name)
    if not os.path.exists(p): return None
    try:
        with open(p, 'r', errors='replace') as f: return f.read()
    except Exception as e: return None

def show_json(name, label, maxrec=2):
    print(f"\n----- {label}  [{name}] -----")
    raw = load(name)
    if raw is None: print("  (file missing)"); return
    raw = raw.strip()
    if not raw: print("  (empty file)"); return
    try:
        j = json.loads(raw)
    except Exception:
        print("  NOT JSON — first 400 chars (probably an SAP error/HTML page):")
        print("  " + raw[:400].replace("\n", "\n  ")); return
    dd = j.get('d', j)
    recs = dd.get('results') if isinstance(dd, dict) else None
    if recs is None: recs = [dd] if isinstance(dd, dict) else []
    print(f"  record count: {len(recs)}")
    if not recs: print("  >>> EMPTY RESULT SET (query valid, but nothing matched)"); return
    keys = [k for k in recs[0].keys() if k != '__metadata']
    print(f"  properties ({len(keys)}): {', '.join(keys)}")
    for i, r in enumerate(recs[:maxrec]):
        print(f"  --- record {i+1} ---")
        for k in keys:
            v = r[k]
            # Expand one nesting level: an $expand'd navigation property is where the
            # moving price lives, so collapsing it to "{...}" would hide the answer.
            if isinstance(v, dict):
                if '__deferred' in v:
                    print(f"    {k} = (navigation, NOT expanded)"); continue
                inner = v.get('results', v)
                if isinstance(inner, list):
                    print(f"    {k} = [{len(inner)} nested record(s)]")
                    for n in inner[:2]:
                        if isinstance(n, dict):
                            for nk, nv in n.items():
                                if nk == '__metadata' or isinstance(nv, dict): continue
                                print(f"        {nk} = {nv}")
                else:
                    for nk, nv in inner.items():
                        if nk == '__metadata' or isinstance(nv, dict): continue
                        print(f"        {nk} = {nv}")
                continue
            print(f"    {k} = {v}")

# The payloads that carry the answers (all small)
show_json('05-stock-sample.json',        'STOCK sample')
show_json('05-stock-adapter.json',       'STOCK 5AS00ADT0000001')
show_json('05-stock-n95filter.json',     'STOCK 5AS13CS00026 (N95: unrestricted 1 / blocked 1)')
show_json('06-product-adapter.json',     'PRODUCT master 5AS00ADT0000001', maxrec=1)
show_json('06-product-valuation.json',   'PRODUCT + to_Valuation (MOVING PRICE?)', maxrec=1)
show_json('07-matdoc-sample.json',       'MATERIAL DOC sample')
show_json('07-matdoc-po-4610002790.json','MATERIAL DOC for PO 4610002790  <<< GR MOVEMENT TYPE')
show_json('07-matdoc-po-4610002947.json','MATERIAL DOC for PO 4610002947  <<< GR MOVEMENT TYPE')

# ---- metadata: the structural answers ----
NS = {'edmx':'http://schemas.microsoft.com/ado/2007/06/edmx',
      'edm':'http://schemas.microsoft.com/ado/2008/09/edm'}
def meta(name, label, want_types):
    print(f"\n=========== {label} metadata [{name}] ===========")
    raw = load(name)
    if raw is None: print("  (file missing)"); return
    print(f"  size: {len(raw)} bytes")
    try:
        root = ET.fromstring(raw)
    except Exception as e:
        # Strict parsing dies on a truncated file, an HTML error page, or any undeclared
        # prefix. Fall back to attribute regex so the names still come through — these are
        # the whole point of capturing $metadata.
        print(f"  strict XML parse failed ({e}) — REGEX FALLBACK:")
        if '<html' in raw[:400].lower():
            print("  >>> This is an HTML page, not EDMX (service error / logon page). First 300 chars:")
            print("  " + raw[:300].replace("\n", "\n  ")); return
        for label, pat in (("EntitySet",    r'<EntitySet\s+Name="([^"]+)"'),
                           ("EntityType",   r'<EntityType\s+Name="([^"]+)"'),
                           ("FunctionImport", r'<(?:FunctionImport|Action|ActionImport)\s+Name="([^"]+)"')):
            found = re.findall(pat, raw)
            print(f"    {label} ({len(found)}): {', '.join(found[:60])}")
        for wt in want_types:
            m = re.search(r'<EntityType\s+Name="'+re.escape(wt)+r'".*?</EntityType>', raw, re.S)
            if m:
                props = re.findall(r'<Property\s+Name="([^"]+)"', m.group(0))
                print(f"    --- {wt}: {len(props)} properties ---")
                print("      " + ", ".join(props))
        return
    # namespace-agnostic tag match
    def tag(el): return el.tag.split('}')[-1]
    ents, funcs, sets = [], [], []
    for el in root.iter():
        t = tag(el)
        if t == 'EntityType': ents.append(el.get('Name'))
        elif t in ('FunctionImport','Action','ActionImport'): funcs.append(f"{t}:{el.get('Name')}")
        elif t == 'EntitySet': sets.append(f"{el.get('Name')} -> {el.get('EntityType','').split('.')[-1]}")
    # An HTML error/logon page is often WELL-FORMED XML, so it parses cleanly and would
    # otherwise report a silent "0 EntitySets". Name the real cause instead.
    if not sets and not ents:
        low = raw[:400].lower()
        if '<html' in low or '<title' in low:
            print("  >>> NOT EDMX — this is an HTML page (service inactive / logon / error).")
            print("  " + raw[:300].replace("\n", "\n  "))
        else:
            print("  >>> Parsed, but contains no EntitySets/EntityTypes — file may be truncated.")
        return
    print(f"  EntitySets ({len(sets)}):")
    for s in sets: print(f"    {s}")
    print(f"  FunctionImports/Actions ({len(funcs)})  <<< the CANCEL/REVERSAL path lives here:")
    for f in funcs: print(f"    {f}")
    for wt in want_types:
        for el in root.iter():
            if tag(el)=='EntityType' and el.get('Name')==wt:
                props=[c.get('Name') for c in el if tag(c)=='Property']
                navs=[c.get('Name') for c in el if tag(c)=='NavigationProperty']
                print(f"  --- EntityType {wt}: {len(props)} properties ---")
                print("    " + ", ".join(props))
                if navs: print(f"    navigation: {', '.join(navs)}")

meta('03-stock-metadata.xml','STOCK',['A_MatlStkInAcctMod','A_MaterialStock'])
meta('03-matdoc-metadata.xml','MATERIAL DOCUMENT',['A_MaterialDocumentHeader','A_MaterialDocumentItem'])
meta('03-product-metadata.xml','PRODUCT',['A_ProductValuation'])
PY
echo
echo "--- CSRF headers ---"
grep -iE '^(x-csrf-token|set-cookie)' "$DIR/08-csrf-headers.txt" 2>/dev/null | sed 's/^/  /' || echo "  (none)"
echo "=========== END DIGEST ==========="
} | tee "$DIGEST"

echo
echo "Digest saved to: $DIGEST  ($(du -h "$DIGEST" | cut -f1))"
echo
echo "SEND BACK, best first:"
echo "  1) $DIR.tgz          (everything — pull it from your Mac with scp)"
echo "  2) $DIGEST           (small; carries the actual answers if scp is awkward)"
echo "  3) or just copy the digest text off this screen"
