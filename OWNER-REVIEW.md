# Owner workspace · 3 Dec 2026

The approved Saqina migrations were applied as one guarded transaction on the Saqina database, after verifying zero orders, zero allocation and 65 products. Do not replay them. Production stock and prices must come from the owner. Do not run tests/sandbox-fulfilment.sql on this schema. It is an obsolete fixture for an earlier local test.

Owner login uses #store-access and server-side owner/manager verification. Use Orders & delivery → Stripe test for sandbox fulfilment. The isolated test stock starts at 99. The shop never deducts test orders from live products. Stripe test checkout uses the sandbox item and an eligible 20% Peekaa benefit. Saqina records paid test orders, retries pending wallet receipts on authenticated read and webhook replay, and shows Used only with a Peekaa receipt. Peekaa stores a separate test ledger. Its authenticated saqina_test_wallet RPC is limited to the caller. Never substitute this simulation for production voucher consumption.

The separate Peekaa SQL installer is scripts/peekaa-test-wallet.sql. Only the SHA256 digest of a dedicated high-entropy test writer is installed. The writer is sensitive Vercel configuration. Do not commit credentials. Live loyalty entitlement balances are unchanged. Real merchant payment activation, native courier automation and live reward spending are outside this test release.
