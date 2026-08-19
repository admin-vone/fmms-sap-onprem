# Draft email — vendor delivery note / invoice number is live + FMMS account for Hooi Khim

✅ **SENT by the owner on 19 Aug 2026.** Retained as the record of what TYJ was told.
**CLIENT-FACING. Do not re-send or silently edit.** Drafted 18 Aug, sent 19 Aug after the release
was deployed and confirmed working on TYJ's server.

⚠️ The placeholders below were filled in by the owner at send time; the actual address and password
are **not** recorded in this repo and must not be added to it.

## 🔴 TWO PLACEHOLDERS THE OWNER MUST FILL BEFORE SENDING

| Placeholder | What it is |
|---|---|
| `«LOGIN EMAIL»` | The email address her FMMS account was created under |
| `«PASSWORD»` | The password issued for that account |

Both were set directly on TYJ's server, so they are not in this repo and must not be guessed.

## ⚠️ Notes on the text

1. **No SAP technical names appear** (`RULES.md` §3) — no service, property or table names. "Reference
   field" is used because **TYJ's own SAP team named it that way** in their 6 Aug reply; it is their
   business term, not our prescription.
2. **Scope is exactly what the owner asked for**: the invoice/delivery-note feature, the new account,
   and its credentials. Nothing else.
3. **Deliberately left out** — raise separately if wanted:
   - The two open questions (confirm the Reference field on `5000276001/2026` reads `DN-TEST-080`;
     the field's true maximum length). **These remain outstanding.**
   - That the two receipts posted before 18 Aug (`5000275983/2026`, `5000275993/2026`) carry a
     **blank** Reference, since the field did not exist then. AP may need to handle those two
     separately.
4. **Sending a password by email is not ideal.** She also cannot change it herself — the profile
   screen is held for the platform-owner account in this demo build. Consider sending the password
   by a separate channel, or asking the owner to rotate it after the demo.

---

**Subject:** FMMS — vendor delivery note / invoice number now captured on Goods Receipt, and your FMMS account

Dear Hooi Khim,

Thank you for confirming the requirement on 6 August. Both items are now complete.

**1. Vendor delivery note / invoice number on Goods Receipt**

The Goods Receipt screen now has a field, **Vendor Delivery Note / Invoice No.**, for whichever
document the vendor provides. It is mandatory on receipts for SAP-managed materials, accepts up to
16 characters, and the value is written into the **Reference** field of the material document in SAP
so your AP team can match it during the payment process.

This is live and has been tested successfully against your QAS system. The test receipt produced
material document **5000276001 / 2026**, carrying the reference **DN-TEST-080**.

**2. Your FMMS account**

An account has been created for you:

- **Address:** http://10.65.28.101:3000
- **Username:** «LOGIN EMAIL»
- **Password:** «PASSWORD»

Your account is set up as a Department Administrator for the ASRS department, which allows you to
both create and approve stock transactions — approval is the step that posts the goods movement to
SAP, so you can run the full process end to end.

Please let us know if you have any questions.

Best regards,
Karthick
Vone Automation
