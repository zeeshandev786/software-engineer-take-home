# NOTES

## Decisions and assumptions

### Pricing module layout
I extracted all pure pricing logic into `api/src/pricing.ts`. The route file imports from it. This keeps the HTTP layer thin and the logic easy to test without spinning up Express.

### Market maker tie-breaking when costs are identical
The spec says "the one with the lowest price wins" but does not define what happens on an exact tie. I keep the first item encountered in array order (stable `reduce`). In practice the seed data has one near-tie (p02, two tier-1 suppliers both pricing out at ≈ EUR 105.26) where this matters; I document it but do not consider it a bug.

### CHF in the seed data (item i012 for product p04)
`fx.json` has rates for EUR, GBP and USD only. Item i012 (supplier Theta Alpine) has a cost in CHF. Because i012 wins p04's market-maker competition on tier alone (tier 1 vs tier 2 for the alternative), no EUR conversion is needed during market-maker selection. However, publishing the price requires converting CHF to GBP/USD, which fails. I chose to return `prices: []` for products whose market maker has an unknown currency rather than throw a 500 error. This is documented in the type comment and handled silently in `computePublishedPrices`. The right fix is to add CHF to `fx.json`; I did not do that because the instructions say not to edit existing documents by hand.

### Margin = 100 (item i014 for product p05)
`price = cost / (1 − 1) = Infinity`. Mathematically correct per the spec formula, but effectively unpriceable. Item i014 is the market maker for p05 (supplier Alpha Wines, tier 0, ACTIVE), so all p05 items get `prices: [{ entity: 'UK', price: { amount: Infinity, ... } }, ...]`. This is a data issue in the seed; I preserve the formula as written.

### Import endpoint design
- **URL**: `POST /api/catalogue-items/import`
- **Request body**: `{ "rows": [ { "productId", "supplierId", "cost": { "amount", "currencyCode" }, "quantity" } ] }`
- **Match key**: `(productId, supplierId)` on non-deleted items. If a match exists, `cost` and `quantity` are updated; `margin` and `disabled` are left as-is.
- **Created items**: `margin` defaults to `null` (effectively 5% per the pricing rule). `disabled` defaults to `false`. `createdBy` is `{ id: "system", name: "Import" }`.
- **IDs**: `crypto.randomUUID()` via Node's built-in `crypto` global (Node 22).
- **Errors**: 400 for malformed input; 422 for references to unknown/deleted products or suppliers. The whole batch fails fast on the first error (no partial writes before the failing row, since we re-read the file each iteration).
- I did not include `margin` in the import payload because the spec only mentions "product, supplier, cost, quantity".

### `enrichItems` reads all data on every request
The spec requires "prices must always reflect the current data." Because the database is JSON files on disk and any PATCH/import can change which item is the market maker, I re-read all collections on every request. For the interview-scale dataset this is fine; in production you would cache or use a real database with change events.

### PATCH response
The original PATCH returned the raw updated document. I now return the enriched document (with `prices` and `isMarketMaker`), consistent with the GET response shape.

### Frontend
I added UK price, US price and Market maker columns to the table. The existing columns and their data are unchanged.

### Deleted products
Item i027 belongs to product p09 (Bianco Nord), which is soft-deleted. The item itself is not deleted, so it appears in the GET response. The spec does not say to filter items whose product is deleted, so I leave it as-is.

---

## Time spent
Approximately 2.5 hours.

## What I would do next
- **Add CHF (and other currencies) to `fx.json`** so p04 gets valid published prices.
- **Handle margin = 100** at the data level (validation on PATCH/import, or a UI warning).
- **Pagination**: the GET endpoint returns all items; at scale you'd want cursor-based pagination.
- **Atomic writes**: the JSON file writes are not atomic. Under concurrent requests you could get a torn read. A proper database or a write-lock would fix this.
- **Auth**: the import endpoint and PATCH have no authentication; in production every mutation would be scoped to a user.
- **Import `margin`**: allow callers to supply a margin per row in the import payload if the business needs it.
