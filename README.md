# Saqina House
An SGD pre-order storefront and owner console. The production Vercel site uses the Saqina House Supabase project for its catalogue, owner settings and order history. Device-local sample mode is available in environments without the database connection, owner ID or public Auth key.

Run npm ci and npm run build. Vercel serves public/ and the api/shop.js function. The local feature branch contains the private Supabase schema in supabase/migrations.

## Live configuration
Configure SHOP_DATABASE_URL with a TLS connection to the Saqina House Supabase pooler and a dedicated server-only database role with narrowly scoped access to the saqina schema. Set SHOP_OWNER_UUID to the verified owner's Supabase Auth user ID and SUPABASE_PUBLISHABLE_KEY to this project's public key. These three settings together switch the UI into live mode. The remote schema starts with no products. Configure authentication email templates and allowed origins for the intended host.

Use Stripe test keys first. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and SHOP_ORIGIN. Subscribe /api/shop?action=webhook to checkout.session.completed and checkout.session.expired. Inventory allocation is reserved transactionally before redirect, and released by the expired-session event. Reconcile reservations after an ambiguous Stripe network failure before opening sales. Validate duplicate event handling and checkout expiration in Stripe test mode before activation.

Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT for device alerts. Confirm receipt on actual installed customer and owner devices. Order history persists even when a push is missed. The current implementation attempts immediate delivery without a retry queue.

## Operating the shop
Open **Inventory** to find a product by name or SKU. Use **Update stock → Set the total on hand** for a count. Include reserved units. The preview shows how many remain available. Use **Receive incoming stock** for a shipment you have already recorded as incoming. Only pre-orders include incoming stock in the available total. New products start hidden. Select individual products before choosing **Bulk edit**.

In **Orders & delivery**, start with overdue orders and **To prepare**. Verify payment and any refund before packing. Record the courier and tracking number at dispatch. Reduce the quantities for a partial shipment. For pickup, choose **Ready for pickup** and then **Mark as collected** after handover. Keep proof private. A cancellation or return changes stock. Handle the refund separately in Stripe.

On phones, **More → Settings** opens delivery fees, pickup instructions, returns and promotions. A zero fee means free delivery. Use **Activity log** for stock history.

For a private local rehearsal, run `npm run build` then `node tests/owner-preview.mjs`. Use the printed loopback URL with fictional data. With Playwright Core, WebKit and Chrome available, run `node tests/owner-operations.cjs` while the server is running. The preview uses an in-memory adapter for workspace actions and simulated authentication. It cannot verify production permissions, payments, notifications or image uploads.

Review the first real collection, payment lifecycle, authorization, fulfilment policies, cross-device tracking and device notifications before launch. Configure the custom domain, auth redirects, Stripe endpoint and SHOP_ORIGIN together when switching hosts.

## Local checkout with Peekaa

On Apple Silicon macOS, run `bash scripts/start-peekaa-login.sh` in one terminal, then `npm run build` and `npm run preview` in another. Open http://127.0.0.1:4328. The identity launcher uses the existing Peekaa checkout at `~/Downloads/loyalty-main` (override with `PEEKAA_REPO`), its local schema, and verified releases of Supabase Auth and PostgREST. All services bind to loopback.

The popup embeds Peekaa’s actual customer app at a separate local origin. Phone and PIN, signup profile and consent, OTP verification and member registration run on this origin. Only configured fixture numbers +65 8700 0000 through +65 8700 0099 are accepted. Use the local test SMS code 719483. New accounts require an unused fixture number. Payments remain simulated. The preview synchronizes only provider-verified identities into the isolated loyalty database. Saqina exchanges a short-lived, single-use code tied to the popup attempt for its own member session. Passwords and provider tokens stay out of Saqina's page.

Add an item and choose guest or member. Member registration, QR enrolment, sale recording, partial correction, full reversal and wallet reads use Peekaa database functions. A member receipt shows the wallet balance immediately after its latest transaction. The sample programme awards one point per dollar of merchandise. Delivery is excluded. The browser retains its local order history and the local database retains wallet state. The preview owner dashboard supports test refunds for the currently signed-in member's orders on that browser.

Run `node tests/peekaa-integration.mjs` for the two-wallet checkout and refund check. It uses fresh synthetic identities, also verifies replay and rejects another member's refund attempt. The shop's hosted checkout integration still requires an authenticated merchant transport, hosted identity provider and Stripe payment events.

The local checkout draft is stored in PostgreSQL under the preview browser's HTTP-only cookie. The cart restores its product quantities, delivery or pickup choice and address independently of browser local storage. Checkout opens the local Peekaa sign-in and registration page. Successful authentication returns to member checkout, and cancellation returns to guest checkout. An existing saved cart requires the same browser cookie. Replacing the preview cookie starts a separate cart.

With the local preview running, use `node tests/cart-revisions.mjs` for stale-write and cart isolation checks. Run `node tests/cart-handoff.cjs` with Playwright and Chrome available to exercise registration, returning sign-in, cancellation, refresh, and wallet credit at phone and tablet widths.
