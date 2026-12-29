# Deploying the shop admin

**The database upgrades itself the first time the new code receives a request.** A Vercel preview does the same. Pushing this branch can therefore upgrade the live database if previews use the live `DB_*` settings.

## Before pushing the branch

1. In Vercel → Settings → Environment Variables, check which database **Preview** uses. Point it at a separate copy, or leave `DB_*` unset for Preview.
2. Do not use real contractor details in that copy.

## Before production

1. Back up, and keep the file somewhere private:
   `mysqldump --single-transaction --routines --triggers -h HOST -u USER -p DATABASE > rajdhani-before.sql`
2. Restore that file into an empty database and confirm it opens. A backup that has not been restored is not verified.
3. Record the contractor data. This only reads, and the file holds counts and hashes, not details:
   `node tools/contractor-integrity.mjs save before.json`

Pick a quiet hour so contractors are not changing data between steps 3 and the comparison.

## After production

1. Open `/admin/dashboard` once. This runs the upgrade.
2. `node tools/contractor-integrity.mjs compare before.json`
   - `same`: identical.
   - `CHANGED`: rows were added or edited. Normal if someone used the app in between; check anything else.
   - `LOST`: stop and restore the backup.
3. Sign in as one existing contractor and check points, rewards and the Visualizer.
4. Make one small bill, print it, then cancel it. Stock should return to its earlier number.

## What the upgrade adds

It creates tables and adds columns with defaults. It does not edit or remove contractor rows.

- Tables: `product_variants`, `product_images`, `inventory_movements`, `customers`, `house_projects`, `invoices`, `invoice_items`, `invoice_payments`, `invoice_returns`, `invoice_return_items`, `bill_drafts`, `retail_settings`.
- Columns on `product_categories` and `products`: listed in `lib/server/retail-schema.ts`.

If the shop upgrade fails, the error is logged and the contractor app keeps working.

## Going back

Redeploy the previous version from Vercel. The old code ignores the new tables and columns, so leave them: dropping them would delete bills and customers. Restore the backup only if contractor data was lost, because a restore also discards everything entered since the backup.
