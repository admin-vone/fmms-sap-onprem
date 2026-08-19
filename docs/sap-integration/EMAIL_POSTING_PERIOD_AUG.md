# Draft email — request to open the August posting period

**CLIENT-FACING. Owner reviews and sends; nothing goes to TYJ except by the owner's hand.**
**Attachment:** screenshot of ST26080001 / ST26080002 showing the two failed postings and SAP's response.

Context: the two postings that succeeded on 28 Jul 2026 (ST26070004 issue, ST26070005 receipt) were
refused on 2 Aug (ST26080001, ST26080002) with a closed-period error. Read path unaffected.

⚠️ **Notes on the text.**
1. The quote below omits the leading `odata:` from `sapLastError` — that prefix is our internal log
   category, not SAP's words (`RULES.md` §3). It *is* visible in the attached screenshot, which is
   acceptable: it appears there as part of a returned error string, not as a design prescription.
2. **The two material documents are cited without saying which is the issue and which is the
   receipt.** `PLAN.md` lists them in GI/GR order while the earlier field notes record 49* as issue
   and 50* as receipt — the sources disagree and this has not been verified. Confirm from the
   ST26070004 / ST26070005 detail panels before labelling them anywhere.
3. No movement types, cost centre or transport names appear in the body (`RULES.md` §3).

---

**Subject:** FMMS ↔ SAP QAS — request to open posting period 08/2026 for company code SG20

Dear Hooi Khim,

Our integration testing on the QAS system is progressing well, and stock reads are working correctly.

On 28 July we posted our two test goods movements successfully — SAP returned material documents
**5000275983 / 2026** and **4900534088 / 2026** (plant SG20, storage location 5009, material
5AS13CS00001, quantity 1; the receipt against purchase order 4610002790, item 10).

We repeated the same two postings today and both were rejected by SAP:

> Posting only possible in periods 2026/07 and 2026/06 in company code SG20

The attached screenshot shows both transactions and the response returned by SAP. Nothing changed
between the two attempts other than the date.

**Could your SAP team open posting period 08/2026 for company code SG20?**

We will repeat both postings once it is open and share the new document numbers for your verification.

Thank you for your support.

Best regards,
Karthick
Vone Automation
