# Required Peekaa checkout — local review

Owner decision, 5 December 2026: customers must sign into Peekaa to buy and use the same account to recover their order history and package progress. No guest purchase route is intended.

## Implemented

- Browsing and building a bag remain available before sign-in. Checkout asks for Peekaa and retains quantities, delivery choice and entered form values through the popup handoff.
- Server-side customer checkout verifies the bounded Peekaa cookie with the existing trusted verification endpoint before reserving stock, inserting an order or creating a payment session. Missing, invalid, expired and unavailable verification fail closed. A shop/owner bearer token alone cannot purchase.
- The server writes the verified Peekaa UUID into both ownership fields for new normal orders. Browser-supplied buyer/member IDs are ignored. Pricing, reservation transactions, Stripe payment creation and webhook confirmation retain the existing integration behavior.
- A dedicated customer-order reader selects only rows whose `peekaa_member` equals the verified member. It supports older linked orders independently of their original shop buyer UUID and has no receipt-age cutoff.
- Owner administration retains the separately verified shop-owner login. It is not granted by a Peekaa customer identity.
- Test purchases and all receipt reads require verified Peekaa sign-in. New Stripe returns use an order-only URL; legacy receipt fragments are stripped and no longer stored as guest access credentials.
- Signed-in tracking refreshes in place every 15 seconds while visible. Expiry, sign-out and account switching hide customer data and offer sign-in. Signing back into the same account on another device recovers its orders.
- Existing customer-facing projections continue to omit staff identities and delivery evidence. Subscriptions, if configured separately, bind to the verified customer identity.

## Validation

- 15 unit tests pass, including identity expiry, provider failure, CSRF, authenticated receipts and denial before test checkout/receipt reads.
- Real isolated local PostgreSQL verifies guest/shop-only rejection before writes, verified identity binding despite forged IDs, recovery of a six-month-old linked order, cross-account isolation, stock rollback on tampered totals and expired-session rejection.
- Browser checks at 1440px and 390px pass for the actual popup message protocol with a synthetic provider, retained bag and pickup choice, synthetic checkout, automatic delivery tracking, expiry, fresh-device recovery, logout and another account seeing no order.
- The existing owner/cart browser regression checks pass on desktop and phone.
- Repeat the database test with `bash scripts/test-member-commerce.sh`. It starts its own loopback-only PostgreSQL fixture on port 45563 and stops it afterward. It uses no production connection or payment credentials.

## Scope and release

The owner reviewed the local preview and approved pushing and deploying this change on 5 December 2026. Source branch: `codex/peekaa-required-checkout`. This release needs no production schema migration, data reassignment, secret change or RLS change. Server-side order ownership is enforced in the new reader and checkout boundary; no database privilege was widened.

Orders lacking an existing verified Peekaa link are not automatically reassigned by matching email or phone. Live counts of these older orders were not read: the connected database tool lacked permission. A separate, evidence-based reconciliation would need owner approval. The implementation does not promise indefinite login sessions or change the underlying order-retention policy; customers sign back in to recover records retained for their account.

Tests use synthetic accounts and stub payment transport. They do not establish a physical production payment or a real customer's notification delivery. Notification provider setup remains separate and unchanged. The previous anonymous 48-hour receipt behavior in CUSTOMER-TRACKING-REVIEW.md describes the deployed version before this proposed policy change.

## Data handling

Existing order details are used for purchaser-controlled checkout and tracking. Identity comes from the existing trusted Peekaa handoff, without new personal fields or contact-data matching. No new provider, retention store, RLS exception, production migration or message sender is introduced. The merchant's existing privacy/retention notices and controller arrangements were not reassessed by this engineering change.
