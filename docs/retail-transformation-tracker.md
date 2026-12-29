# Rajdhani Connects: shop admin and Visualizer tracker

Branch `feature/voice-first-retail-admin`. Not pushed or merged to `main` by this work.
Status words: **Tested** (an automated check covers it), **Implemented** (built and opened, no dedicated check), **Partial**, **Pending**.

## Protected areas

| Rule | Evidence |
|---|---|
| Contractor data is unchanged by the upgrade | `tests/integration/contractor-protection.test.ts` builds the `main` schema, fills it, upgrades it and compares every old row and column. |
| Only the Visualizer changes in the contractor app | `git diff --stat origin/main -- app/contractor components/contractor` lists Visualizer files only. |
| Contractor Management pages are unchanged | `git diff --stat origin/main -- components/admin/contractors "app/admin/(panel)/contractors" components/admin/ui.tsx` is empty. The admin menu and header around every admin page did change. |
| Other contractor pages still open | `tests/retail-browser.mjs` signs in and opens each one at phone size. |
| Printing contractor pages is unchanged | Print rules apply only to pages that contain an invoice sheet. |

## Status by phase

| Phase | Item | Status |
|---|---|---|
| 1 | Hindi home, summaries, ten tiles, mic navigation, spoken page help | Implemented; command parsing Tested |
| 2 | Category → type → product → variants, up to 8 photos, listen button | Implemented |
| 3 | Bill by voice, touch or typing; server prices; whole-paise maths | Tested |
| 3 | Drafts, part returns, credit notes, cancellation, no double posting | Tested against MySQL |
| 3 | A4 and thermal print, tax and non-tax headings, WhatsApp link | Implemented. PDF is the browser's "Save as PDF". WhatsApp sends text, not a file. No printer was tested. |
| 3 | Speech on the device (Whisper base, Apache-2.0, about 77 MB on first use) | Partial. The worker ran in desktop Chrome and sent no audio. Hindi accuracy and speed on a phone are not measured. |
| 4 | Estimator: description, questions, floors, L shapes, walls, stairs, kitchen, bath, wastage, three price options, quotation, convert to bill | Tested (maths, parser, save and convert) |
| 5 | Visualizer: compact toolbar, undo and redo, seven tool tabs, four-position sheet, full screen that keeps the 3D view, tile gallery with recent and favourites, five-step room, photo before/after slider, Auto/Fast/Balanced/High | Tested in Chrome at phone size |
| 5 | Visualizer in Hindi | Pending. Wording is English, like the rest of the contractor app. |
| 6 | Stock by category, low and out filters, voice changes after confirming | Implemented; stock posting Tested |
| 6 | Customers, credit, payments | Tested against MySQL. A payment spoken by voice is recorded as cash. |
| 6 | Rewards Engine | Partial. New Hindi icon menu and larger controls; the forms inside keep their English wording. Rules, balances and history are untouched. |
| 7 | Reports, net of returns, spoken answers | Implemented |
| 8 | Hindi/English switch for the admin | Pending. The admin is Hindi first with some English subtitles; about 775 phrases need translating. |
| 9 | Admin check, validation and audit log on each change; row locks; retry keys | Tested for bills, payments and stock |

## Speech and privacy

- `lib/voice/engine.ts` defines the engine. **Browser** speech is the default and may send audio to the browser's or phone's provider; the screen says so. **Device** speech downloads the public model once, then runs locally.
- Someone who picks device speech is never moved back to browser speech.
- The mic listens only after a press. Recordings are not stored.
- Bills, payments and stock change only after the ✓ button.

## Running the checks

```
npx tsc --noEmit
npm test
node --test tests/visualizer.test.mjs
docker run -d --name rajdhani-test-db --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=local-test-only -p 127.0.0.1:3307:3306 mysql:8.4
npx tsx --test tests/integration/*.test.ts
npm run build
PW_CORE_DIR=... CHROME_PATH=... node tests/retail-browser.mjs
```

The database tests refuse any host other than this computer. `tests/visualizer-auth.mjs` also needs an empty `visualizer_acceptance` database; see `.github/workflows/visualizer-checks.yml`.

## Not tested on real devices

Android and iPhone microphones, iPhone Safari, WebXR on a phone, a thermal printer, WhatsApp hand-off and slow mobile data.
