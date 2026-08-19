# Annexure corrections — to apply BEFORE submitting the updated set to TYJ

**INTERNAL. Not for the client.** This is an editing instruction list in the style of
`FMMS360_Annexure_Documentation_Update_Instructions_v4.0.docx`. It corrects defects the
**24 July update introduced**, plus one cross-document conflict it exposed.

Source files reviewed (`~/Desktop/ChatGPT context fmms/`):

| | Original (18 Jul, issued to TYJ) | Updated (24 Jul, not yet issued) |
|---|---|---|
| A | `Annexure-A_Software_Scope_of_Deliverable_v1_5.docx` | `Updated_Annexure-A_..._v1_5 3.docx` |
| B | `Annexure-B_AMC_and_SLA_v1_0.docx` | `Updated_Annexure-B_..._v1_0 3.docx` |
| C | `Annexure-C_OnPremise_..._v1_0.docx` | `Updated_Annexure-C_..._v1_0 2.docx` |
| D | `Annexure-D_Deliverables_and_Training_Schedule_v1_0.docx` | **not updated** |
| E | `Annexure-E_SAP_Integration_Scope_v1_0.docx` | **not updated** |

---

## 0. What the 24 July update actually did (verified by diff)

**It did NOT introduce the technical commitments that outrun the current build.** Those are
identical in both versions and are already in TYJ's hands — verified by counting each claim in
original vs updated: replicas 21/21, observability stack 11/11, backup detail 8/8, RPO/RTO 21/21,
TLS 5/5, RAID 6/6, server spec 6/6. They are tracked separately in
`docs/ANNEXURE_BUILD_BACKLOG.md`, not here.

What the update changed:

| Doc | Change | Verdict |
|---|---|---|
| A | 2FA removed from Module 18 and the feature list | ✅ Correct — matches the 19 Jul owner decision |
| A | "50 users" → "50 named users" | ✅ Clarification |
| A | "OData interface" → "OData API interface" | ✅ Harmless |
| A | "Notice statistics" → "Common notice across departments…" | ✅ Deliberate scope removal (owner-confirmed 25 Jul) |
| A | "(Desktop, Tablet, Mobile)" → "(…Mobile-80%)" | ✅ Accurate, stays (owner-confirmed 25 Jul) |
| A/B/C | Author name removed from *Prepared by* | ✅ Company attribution |
| B | 3 grammar regressions | ❌ **Fix — items 1–3** |
| C | 2FA removed (TC-08, criterion 2, glossary) | ✅ Correct, and complete — 0 leftover refs in all 5 docs |
| C | TC-08 left as "Not used \| Nil" | ❌ **Fix — item 4** |
| C | M1 milestone lost a separator | ❌ **Fix — item 5** |
| C | Training completion certificates removed | ❌ **Fix — item 6** (conflicts with D) |

---

## 1. Annexure B — restore "hypercare"

**Locate:** `Post go-live stabilisation (hyper care) | 30 days from go-live, per Section D.4 …`
**Replace with:** `Post go-live stabilisation (hypercare) | 30 days from go-live, per Section D.4 …`

*Why:* the original read "hypercare", which is the standard industry term and is how the main
agreement's Section D.4 language is understood. The update split it into two words.

## 2. Annexure B — subject/verb agreement

**Locate:** `faults attributable to these sits outside the SLA.`
**Replace with:** `faults attributable to these sit outside the SLA.`

*Why:* the subject is plural ("faults"). The original was correct; the update broke it. This sits in
the SLA exclusions clause, which is exactly the sentence a client's procurement team reads closely.

## 3. Annexure B — subjunctive in the worked example

**Locate:** `If the one-time FMMS software licence fee was, for example, S$100,000,`
**Replace with:** `If the one-time FMMS software licence fee were, for example, S$100,000,`

*Why:* hypothetical, so the subjunctive is correct. Minor, but it is in the AMC fee illustration.

## 4. Annexure C — TC-08 must not read "Not used | Nil"

**Locate (acceptance test table):** `TC-08 | Not used | Nil`
**Replace with:** `TC-08 | Reserved | Not applicable — two-factor authentication is not in scope for v1.5`

*Why:* a numbered test case left blank in a document TYJ signs reads as an oversight rather than a
decision, and invites the question "what was TC-08?". Renumbering TC-09 onward is the alternative,
but that breaks the cross-references in acceptance criterion 2 and in Annexure D — so an explicit
reserved row is the lower-risk fix.

⚠️ **Check the surrounding rows** when applying: acceptance criterion 2 already had its 2FA
reference removed correctly (`…can authenticate, and perform their role-specific core workflows |
TC-07, TC-09, TC-11`), so TC-08 is genuinely unreferenced. Confirm no other row cites it.

## 5. Annexure C — restore the missing separator in M1

**Locate:** `… · witnessed restore test full internal test cycle (Section 13.2) | 5–6 weeks …`
**Replace with:** `… · witnessed restore test · full internal test cycle (Section 13.2) | 5–6 weeks …`

*Why:* the update dropped the `·` between two distinct M1 activities, merging them into one
nonsensical phrase. The original was correct.

## 6. Annexure C — restore training completion certificates

**Locate:** `Software application user manuals and remote training programme`
**Replace with:** `Software application user manuals and remote training programme with completion certificates for authorised personnel`

*Why (owner ruling, 25 Jul): certificates ARE issued.* The update removed them from C, but
**Annexure D still commits to them in four places** and was not updated:

- D §Purpose: "…defines the remote training programme **and completion certificates** for authorised personnel"
- D §2: "…the remote training programme **with certificates** (Section 7)"
- D §7: "**Completion certificates are issued** to named authorised personnel who complete their training track, **per CTC Section 2.4**"
- D deliverables register, row 12: "**Training completion certificates** | Per-person certificate | After each track | Section 7"

D cites **CTC Section 2.4** as the basis, so the commitment originates in the main agreement, not in
the annexure. Removing it from C created a conflict with both D and the CTC.

⚠️ **Verify against CTC Section 2.4 before applying.** I have not seen the main agreement. If 2.4
does *not* commit to certificates, the correct fix is the opposite one — strip them from D as well —
and that is an owner decision, not an editing change.

---

## 7. Applying this list

- These are the **only** changes needed to the updated A/B/C before submission. A needs nothing.
- **Do not silently re-issue** anything already with TYJ. A, B and C v1.0/v1.5 went out 18 July;
  the corrected set should carry a new revision marker and a one-line change note.
- **D and E were not updated at all.** D needs no edit if item 6 is applied (C moves to match D).
  E is unchanged and remains accurate — its SAP content was verified against the live system on
  24 July and its R-01 (plain HTTP to SAP) disclosure is correct and should be preserved.
- ⚠️ **File-naming hazard:** the updated files carry browser duplicate suffixes
  (`… v1_5 3.docx`, `… v1_0 2.docx`). Before issuing, rename to a clean, explicit revision so the
  wrong copy cannot be sent. There may be other copies of these files on disk.
