# Information needed from TYJ before integration build starts

**Status: SAFE TO SHARE with TYJ** — this list states WHAT we need, per the team-lead rule it deliberately contains no SAP-side technical prescriptions. Do not add protocol names, function/service names, or movement-type numbers to this file. When answers arrive, record them (with technicals) in `docs/sap-integration/PLAN.md` §2 instead.

## A. Connectivity (needed first — blocks everything else)

1. How do we reach the SAP system from the FMMS server? (hostname or IP + port, and whether it is reachable directly over the internal network or goes through a gateway/middleware server.)
2. Do we access it over HTTP or HTTPS? If HTTPS, please share the certificate chain (or the internal CA certificate) so our server can trust it.
3. Is any firewall change needed so the FMMS server can reach the SAP server? Who raises that request and how long does it take?
4. How do we (the vendor, connecting by VPN to the FMMS server) test the connection — can we get a simple "is it reachable" check we're allowed to run?
5. A network/Basis contact person (name + channel) for connection problems, and their working hours.

## B. The interfaces themselves

6. For **reading parts/stock data**: the exact endpoint/service details, a sample request, and a sample response with real (non-production) data.
7. For **posting Goods Issue and Goods Receipt**: the exact endpoint/service details, one sample request each for an issue and a receipt, and the response we should expect (including the document number that comes back).
8. Written field list for both directions — names, types, lengths, and which fields are mandatory.
9. What error responses look like — one example of a failed posting response, so we can display meaningful messages to users.

## C. Credentials and permissions

10. A dedicated service account for FMMS (not a personal user), with the permissions needed to read the stock data and post the two movement types. How will credentials be shared securely (not email plain-text)?
11. Does the account's password expire? If yes, what's the rotation process during the demo window?

## D. Test data and environment (this is a non-production system)

12. Which plant and storage locations should we use for the demo? Please confirm the sample values from the earlier document are still valid.
13. 3–5 test material numbers that are fully set up for the demo plant/storage locations (i.e., stock movements against them will actually work), with current stock quantities.
14. Are the relevant posting periods open in this system, and who keeps them open during the 14–21 day test window? (A common cause of "posting failed" errors in test systems.)
15. Is this system refreshed/reset on a schedule? If a refresh lands during integration or testing, our test data disappears — can refreshes be paused or can we be warned?
16. May we post test movements freely, or is there a limit / cleanup expectation?

## E. Process confirmations

17. Confirm the matching key between SAP materials and FMMS parts (we propose the material code), and that parts are created/edited only in SAP with FMMS mirroring them.
18. Confirm storage-location ↔ FMMS department mapping and who enters the department data in FMMS.
19. When a posting fails on the SAP side (e.g., period closed, material blocked), what should FMMS do — retry automatically, queue for manual retry, or alert someone? Who on TYJ side gets alerted?
20. Exact start and end dates of the 14–21 day evaluation window, and who signs off at the end.

## F. Demo terms

21. Confirmation that the application locks automatically at the end of the evaluation window, and the expected behaviour after lock (full lock vs. read-only export of their data).
22. Who at TYJ is the contact for extending or ending the evaluation early?
