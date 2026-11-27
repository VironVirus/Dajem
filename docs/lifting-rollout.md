# Lifting and invoice rollout

## Implemented locally

- All seven supplied workbook filenames are estate choices. The server-side catalog contains only a plot reference, area in square metres, and source layout; no owner or contact information is bundled into the browser. Plot lookup requires a signed-in session.
- An authenticated customer can start a lifting application, track its KYC and owner-authorization status, download a blank or prefilled PDF form, and upload a signed PDF/JPG/PNG (maximum 5 MB) for review.
- Server-side plot validation prevents invented estate/plot combinations. A lifting job cannot be marked in progress or complete until both KYC and owner authorization are verified.
- Every recorded paid `Order` has an invoice number and an authenticated, downloadable PDF invoice. Existing HTML receipts remain available.
- Anonymous page requests redirect to `/access`. Sign-in, verification, password reset, payment callback, and API endpoints remain reachable as required by their separate controls.

## Not yet live or verified

- No identity-verification provider was selected or configured. `Pending verification` is a real pending state, not a successful KYC result. Do not collect NIN/BVN or upload identity cards to the platform's shared state JSON. Select a provider, approve its data-processing terms and price, integrate its official API, store only a decision/reference, and test with its sandbox before enabling a continuation step.
- None of the workbooks has a landowner email column. An applicant-supplied address must not be treated as proof of ownership. DAJEM must establish the owner or authorized estate-management contact independently before an online authorization invitation can be sent. Owner authorization and signed documents also need an admin review workflow before a plan is released.
- `MAJESTIC ESTATE.xlsx` has `CLIC ESTATE` in its first worksheet title. The imported records are labeled by filename, as requested, but the source conflict needs confirmation before staff rely on the catalog.
- Existing survey inquiries are not payment transactions. The current checkout records farm and property orders; survey billing needs a server-verified payment intent and order before a survey invoice can be issued. Do not generate a paid invoice from an unverified admin status label.
- The login wall hides the public marketing pages from anonymous visitors and search engines. Confirm that business decision on staging before deployment.

## Release checks

1. Verify the seven estate catalogs and the Majestic source with DAJEM staff.
2. Test legacy and Supabase sign-in, email confirmation, 2FA, password recovery, callback URLs, and mobile navigation on staging.
3. Test a real provider sandbox KYC result, a failed result, and an unavailable-provider state. No plan may proceed from the latter two.
4. Test owner contact verification and form handling without sending an authorization request to an unverified address.
5. Test invoice access as the owner, another customer, and an anonymous visitor; only the owner or admin should receive the PDF.
6. Confirm backups contain the new applications, uploaded forms, and payment records; restore to staging before production release.
