# Rajdhani Connects — Voice-First Retail Admin Transformation

Branch: `feature/voice-first-retail-admin` (never merged to `main` from here).
Tracker key: ✅ done · 🟡 partial · ⏳ pending (not started in this branch)

## Non-negotiable boundaries — verified

| Rule | Status | Evidence |
|---|---|---|
| Existing contractor data preserved | ✅ | Only additive DDL (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN` with defaults). No `UPDATE`/`DELETE`/`TRUNCATE` on contractor tables, no seeding of production data. |
| Contractor app: only Visualizer may change | ✅ | No file under `app/contractor/**` or `components/contractor/**` was touched in this branch. |
| Admin Contractor Management untouched | ✅ | No file under `components/admin/contractors/**` or `app/admin/(panel)/contractors/**` changed. Rewards Engine UI files unchanged. |
| Authorized admin modules only | ✅ | New/changed UI lives in dashboard, products, billing, bills, estimator, inventory, customers, accounts, reports, settings, plus sidebar navigation. |

Protected-file check before merge:

```
git diff --stat main -- app/contractor components/contractor app/admin/'(panel)'/contractors components/admin/contractors components/admin/rewards
# expected: empty
```

## Database migrations (additive, automatic on first request)

Source of truth: `lib/server/retail-schema.ts` (`runRetailMigrations`, called from `lib/server/db.ts` `runMigrations()` and after fresh schema install). Mirrored into `database/schema.sql`.

New tables: `product_variants`, `inventory_movements`, `customers`, `house_projects`, `invoices`, `invoice_items`, `invoice_payments`, `retail_settings`.

New nullable/defaulted columns on existing catalogue tables: `product_categories.hindi_name`; `products.hindi_name, aliases, subcategory, material, colour, finish, thickness_mm, purchase_price, selling_price, pricing_unit, pieces_per_box, coverage_per_box, stock_qty, min_stock, tax_rate`.

Rollback: drop the eight new tables and drop the added columns listed above. Existing rows are unaffected because every added column is nullable or has a default. Take a `mysqldump` backup before deploying to production and compare `SELECT COUNT(*) FROM contractors` and reward ledger counts before/after.

## Phase status

### Phase 0 — Audit
- ✅ Audit: Next.js 16 App Router + MySQL (`mysql2`), admin shell with "lux" theme, rewards engine, contractor catalogue (`product_categories`, `products`), contractor app untouched, Visualizer is `components/contractor/visualizer/tile-visualizer.tsx` (Three.js + photo/AR pipeline).
- ✅ `Permissions-Policy` now allows `microphone=(self), camera=(self)` (it previously blocked both, which would have blocked voice and camera).

### Phase 1 — Admin panel transformation
- ✅ New shop home at `/admin/dashboard`: large Hindi tiles (नया बिल, सामान, मकान का हिसाब, पुराने बिल, स्टॉक, ठेकेदार, इनाम, ग्राहक, पैसे का हिसाब, रिपोर्ट), today's sales / received / outstanding / low-stock summaries, pending reward jobs banner, recent bills.
- ✅ Prominent mic bar with Hindi voice navigation (`parseShopCommand`) and quick example chips.
- ✅ Sidebar navigation (दुकान group) with Hindi labels; contractor management and rewards engine links unchanged.
- 🟡 Hindi spoken guidance on every page: dashboard answers aloud (navigation, price, outstanding); billing and estimator speak their replies. Optional per-page guidance is not on every screen yet.
- ⏳ Full Hindi/English UI language switch (currently Hindi-first labels with English subtitles).

### Phase 2 — Product catalogue
- ✅ Category-first flow: `/admin/products` (category photo cards with counts) → `/admin/products/category/[slug]` (product gallery) → `/admin/products/item/[id]` (details, edit, variants, stock).
- ✅ Visual product cards: photo, Hindi name, brand, size, selling rate + unit, pieces/box, coverage/box, finish, stock badge, "बिल बनाओ" and "स्टॉक" actions.
- ✅ Product master fields incl. Hindi name, spoken aliases, subcategory, material, colour, finish, dimensions, purchase/selling price, pricing unit, pieces per box, coverage, stock, min stock, tax rate, images, status.
- ✅ Variants (`product_variants`) with own dimensions, finish, colour, prices, unit, packing, stock; variants are sold as separate items in billing and the estimator.
- ✅ Units: sq ft, sq m, running ft/m, piece, box, slab, kg, bag with conversions in `lib/retail/units.ts`; incompatible conversions refused.
- ✅ Category manager: add/edit categories with Hindi name, photo, order, status.
- ⏳ Multiple photos per product (primary image only today — the existing catalogue columns hold one image + one texture).
- ⏳ Image-based product search in billing (photo is shown, search is by text/voice).

### Phase 3 — Voice-first billing
- ✅ `/admin/billing`: customer search + add, voice bar, product picker (photo grid, category chips, text search), line items with boxes/pieces/coverage, discount ₹/%, GST (when enabled in settings), received amount + method, balance, numeric keypad, confirm dialog.
- ✅ Hindi/Hinglish command parser (`lib/voice/commands.ts` + `lib/voice/numbers.ts`): customer by name/mobile, add item with quantity+unit+size ("दो बाई दो वाली टाइल्स के दस बॉक्स"), discount, payment, udhar, remove last, set quantity, finalize, ambiguous product/customer chooser, unknown customer offered for creation. Covered by unit tests using the brief's examples.
- ✅ Hindi numbers incl. डेढ़/ढाई/सवा/साढ़े/पौने/पंद्रह सौ/हजार/लाख; "दो" after a verb (जोड़ दो) is not read as a number.
- ✅ Server-authoritative pricing: `lib/server/billing.ts` reloads product/variant rows `FOR UPDATE`, recomputes every line with `lib/retail/units.ts`, integer paise maths (`lib/retail/money.ts`), conditional stock update (`stock_qty >= ?`) prevents negative/duplicate stock, idempotency key prevents double posting.
- ✅ Invoice management: unique numbers `RC-YY-NNNNN`, `/admin/bills` search + status filter, `/admin/bills/[id]` printable A4/thermal-friendly sheet (print CSS), manual WhatsApp share link, payment history, cancellation with reason (stock restored once, negative payment posted so cash reports stay true).
- 🟡 PDF invoices: use the browser's "Save as PDF" from the print sheet (no server-side PDF renderer bundled).
- ⏳ Returns/credit notes beyond full cancellation; drafts of bills; configurable tax/non-tax invoice formats (single format + optional GST toggle today).
- ⚠️ Voice engine: uses browser `SpeechRecognition` (`hi-IN`) + `speechSynthesis`. The UI discloses that the browser/OS speech provider may process audio and that nothing is stored. Local models (Vosk / whisper.cpp) are **not** bundled.

### Phase 4 — Smart house estimator
- ✅ `/admin/estimator`: voice or typed house description → rooms with dimensions (`lib/voice/house.ts`); manual add/edit/duplicate/delete per space; dimensions not spoken are flagged "अनुमानित नाप".
- ✅ Floor, wall (gross − door/window deductions, clamped ≥ 0), skirting (running ft + area), kitchen counter/backsplash, staircase (treads, risers, landings, optional cladding), wastage presets, tile/box/piece rounding, adhesive + grout with configurable specs.
- ✅ Consolidated material list (product → quantity in its pricing unit, boxes/pieces/coverage, amount), unassigned areas, warnings ("अनुमानित गणना — साइट पर जांचें").
- ✅ Save draft / save quotation (`house_projects`), reopen saved projects, convert to invoice (stock deducted only at invoice creation).
- 🟡 Project history list on `/admin/estimator`; quotations download/print via the invoice-style printed sheet only after conversion.
- ⏳ Three auto-generated Budget/Standard/Premium options (manual product replacement already works and recalculates immediately).
- ⏳ Multi-floor duplication helper (floors field exists; rooms are added per floor manually).

### Phase 5 — Mobile Visualizer redesign
- ⏳ Not started in this branch. Existing Three.js / photo / AR engines and the contractor Visualizer page are untouched. This phase needs dedicated work and device testing before merge.

### Phase 6 — Inventory, Customers, Rewards
- ✅ `/admin/inventory`: filters (all / low / out), expandable stock adjust per product/variant (add / set / remove, quick amounts, unit conversion), movement history with who/when/why.
- ✅ `/admin/customers` directory with voice-friendly search (name/mobile), add/edit, profile page with bills, outstanding, payment history, record-payment (FIFO across bills or chosen bill, overpayment refused).
- ✅ `/admin/accounts`: total outstanding, received today/month, month sales, debtor list, recent payments.
- ⏳ Rewards Engine UI redesign — intentionally untouched in this branch (existing UI kept working; balances/rules untouched).

### Phase 7 — Reports
- ✅ `/admin/reports`: today/week/month/year tabs, sales, received, average bill, estimated profit (only when purchase price exists), cancelled bills, top products bars, category sales bars, payment method split, spoken summary via "रिपोर्ट सुनाओ".
- ✅ Reports use IST day boundaries (`lib/server/retail-settings.ts`).

### Phases 8–9 — Accessibility, security and data integrity
- ✅ Large touch targets (min 44–64 px), Hindi-first labels, high contrast, text alternatives for status badges, confirmation dialogs, voice error recovery messages, manual fallbacks everywhere.
- ✅ Every mutation runs through server actions that call `requireAdmin`, validate with zod, re-check prices/stock server-side, write to `audit_logs`.
- ✅ Sensitive data: customer/contractor data never rendered to the contractor app; new admin modules are behind the existing admin session.
- 🟡 Settings (`/admin/settings`) for shop details, GST on/off, estimator defaults, logo; not all previously hard-coded labels are localised.

## Tests

| Check | Result |
|---|---|
| `pnpm test` (`tests/retail-core.test.ts`, `tests/voice-estimate.test.ts`) | 20 / 20 pass — money rounding, GST/discount/credit totals, unit conversions, spec billing examples, Hindi numbers, verb "दो" handling, voice billing commands (brief examples), ambiguous product/customer, navigation commands, house description parsing, floor/wall/skirting/staircase maths, wastage/box rounding, consolidated estimate with adhesive/grout |
| `pnpm exec tsc --noEmit` | clean for `app/`, `components/`, `lib/`, `tests/` |
| `pnpm exec next build --webpack` | succeeds, all new routes compiled as dynamic |

## Not yet verified (blockers in this workspace)

- **Live MySQL integration tests** could not run: this sandbox has no `DB_*` environment variables and no MySQL server, so admin pages redirect to login and DB flows (migrations, invoice finalisation, stock deduction, payments) are verified by type-check/build/unit tests only. Run against a staging copy of the database before production:
  1. Backup database (`mysqldump`).
  2. Load `/admin` once to apply additive migrations, confirm table counts.
  3. Smoke: create category → product with photo/rate/stock → voice bill → print → cancel → stock restored.
  4. Estimator: voice description → save quotation → convert to bill.
  5. Confirm `contractors`, `contractor_credentials`, `reward_*`, sessions rows unchanged.
- **Physical device tests** (Android Chrome microphone, iPhone Safari speech, thermal printer, slow network) are pending.
- **Local/offline speech models** and AR/Visualizer work are pending as noted above.
