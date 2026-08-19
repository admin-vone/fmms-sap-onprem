# DRAFT — follow-up email to TYJ (19 Jul 2026)

**Status: DRAFT for the owner's review. Nothing is sent by an agent, ever — the owner copies the body
below into the mail thread ("RE: Reg: NDA Agreement for Review and Execution") and sends it.**
Client-safe: it asks only for access and states our intent in plain terms. This file stays internal;
only the email body travels.

Recipients (same as the 17 Jul exchange): To — Than Tun, Loo Hooi Khim, Bryan Tan.
CC — Paing Khant Kyaw, Wen Lieh Loo, Beng Kwee Lim, periyasamy@voneautomation.com, Jothimani.

---

Subject: RE: Reg: NDA Agreement for Review and Execution — FortiClient VPN access for SAP testing

Hi Than Tun, Hooi Khim, and Bryan,

Thank you for the field mapping, the POC materials, and the purchase order details — that covers what
we needed on the goods issue side.

To move ahead with the test postings, could you please renew/extend our FortiClient VPN access to the
FMMS server? All the testing runs from that server, so this is the only thing holding us up at the
moment. Do let us know if anything is required from our side to raise the request.

Once access is restored, we will post goods receipts against the purchase orders you shared, keep all
test postings at a quantity of 1, and reverse each one by cancelling the material document after
testing. We will confirm the remaining technical details directly against the test endpoints. If
anything here does not match your process, please let us know and we will adjust.

Thank you.

Best Regards,
Venkataswara Jagadeesan
V-One Automation Solutions Pvt. Ltd.

---

## Internal notes on this draft (do not send)

**Shape (owner ruling, 19 Jul):** one real ask — VPN access — plus a short statement of intent they can
veto. None of the remaining open items is a hard blocker: each becomes answerable empirically on first
connection, against a sandbox with test data. Asking five questions would stall on their reply for
things we can settle ourselves in an hour.

**What the intent paragraph quietly covers, and why it is stated rather than asked:**
- *GR movement type* (OI-02 GR half) — for a PO-referenced receipt the movement type is standard and
  normally derives from the PO reference; we can also confirm it by READING receipts already posted
  against PO 4610002790 / 4610002947. Saying "goods receipts against the purchase orders you shared"
  gives them the chance to correct it without being asked a question.
- *Reversal method* — stated as document cancellation (PLAN §3 decision 8), which needs no movement
  type. This is the fourth time the topic has come up; framing it as our intent stops the loop, and if
  their process is reversal-movement posting instead, this sentence invites the correction.
- *Test quantity 1* — restates our earlier commitment, and satisfies RULES §11 (never post to their
  system without their awareness): they are told what we will post before we post it.

**Deliberately left out of the email:**
- *Reference field (OI-04)* — fully self-serve: we write the FMMS transaction number into a standard
  document header text field and verify the read-back ourselves. An internal implementation detail;
  mention it during the test session, not in a short access request.
- *Posting periods / QAS refresh (D14–D16)* and *test-window dates (E20)* — owner ruling: handle both
  once VPN access exists. A closed period surfaces immediately as a failed test posting, and the
  window dates belong to a later conversation.
- *OI-06* (Transfer/Adjustment/Scrap) and *OI-07/OI-08* (go-live scope) — production-stage topics under
  the two-stage model; not demo blockers.

**Verification caveat (REASONING.md move 8):** the "we can work this out ourselves" judgement rests on
standard SAP behaviour, INFERRED — not verified against TYJ's service metadata, which cannot be read
until VPN access exists. First connection either confirms it or turns one of these back into a real
question. Say so plainly if that happens rather than quietly guessing.
