# Customer tracking verification — 5 December 2026

The approved interface updates and 30% animation slowdown were deployed from commit `80c6f22444ca0cf4413c21794f77c96630a92e9a`. The owner reviewed the signed-in and signed-out previews and approved deployment of the customer-tracking follow-up on 5 December 2026. Its source branch is `codex/customer-tracking-followup`.

## Live findings

- Normal orders belong to a verified shop account. `/api/shop?action=orders` checks that account and limits non-admin queries to `buyer=user.id`.
- Peekaa sign-in is a separate identity. Test purchases are listed by the verified Peekaa member ID. Signing into Peekaa does not sign the customer into the shop-account order list.
- There is no normal guest checkout: the normal checkout endpoint requires shop authentication.
- A signed-out test customer can retrieve one receipt with the original test payment-session proof, for 48 hours after the order was created. A guessed order ID alone does not grant access. This does not provide permanent guest tracking or cross-device order recovery.
- Owner fulfilment changes are stored in the order's status, event history and parcel state. The previous customer view showed limited parcel information and stopped polling once payment/wallet processing had finished.
- The live public configuration has no browser-alert public key. The app therefore does not offer browser alerts. No email, SMS or WhatsApp status-delivery integration is implemented in this repository. Payment receipts configured independently in Stripe were not audited.
- Browser-push delivery exists for normal shop-account orders when configured and subscribed. It is best-effort, has no retry queue, and is not wired to sandbox-owner fulfilment changes. Physical notification delivery was not claimed or tested.

## Verified local follow-up

- Refresh delivery progress in place every 15 seconds while a tracking page is visible, including after payment has completed. Manual refresh remains available.
- Show customer-safe fulfilment history, parcel status, courier and tracking reference for normal orders and authenticated/receipt-based test orders.
- Show a recent-receipt recovery link in the same browser tab, explain its 48-hour access limit, and offer sign-in when access expires.
- Separate shop-account order access from Peekaa test-order access clearly.
- Explain that automatic messages are not enabled instead of implying that an update was sent.
- Strip staff identities, evidence and internal parcel metadata from customer delivery timelines.
- Keep current authentication, member/buyer scoping, exact receipt matching and receipt expiry. No RLS, schema, production data, production secrets or access lifetimes were changed.

## Validation

- Live release: deployment READY; public bundle and browser checks confirmed text layering, slower animation and add-to-bag without remounting the hero.
- 13 local unit tests pass, including customer projection, verified-member query scoping and signed-out receipt matching/expiry.
- Browser tests at 1440px and 390px pass for guest receipt auto-updates, recent-receipt recovery, expiry, Peekaa-member scoping and normal shop-account tracking.
- The existing desktop/mobile cart and owner-module browser checks still pass.
- These tracking tests use synthetic records and local request handlers. They do not establish physical alert delivery or an authenticated live customer's end-to-end experience. No real order was changed to test tracking.

## Data handling notes

The follow-up displays an existing purchaser's own fulfilment data for the existing order-tracking purpose. It collects no new contact fields, introduces no provider or overseas transfer, sends no messages, and adds no database retention. Actual business/controller roles and notice coverage were not newly verified by this engineering change. The existing receipt proof stays in tab-scoped session storage; backend access remains limited to 48 hours. Existing access/correction channels and order retention policy are unchanged. No health, NRIC, child or advisory data is introduced, and no wallet, payment or reward balance is changed. The customer projection and access boundaries have explicit regression checks.

## Remaining decisions

1. Release approval received on 5 December 2026; verify the production deployment and customer routes after release.
2. Choose a transactional notification channel and connect its provider. Sending and delivery status need testing with an owner-controlled recipient before customer notifications can be claimed working.
3. If permanent signed-out or cross-device guest tracking is required, design a dedicated revocable order-scoped tracking credential and delivery route. Do not remove the existing receipt expiry or expose orders by ID alone.
