# PROMPTS

This file records the prompts used with an LLM (Claude Code / claude-sonnet-4-6) during this exercise.

---

## 1 — Initial codebase exploration

**Prompt (paraphrased):**
> Explore the repository at `/c/Users/HP/software-engineer-take-home` and give me a comprehensive overview: directory structure, all source files, all data files, existing routes, package.json files, and any existing tests.

**Purpose:** Understand the shape of the codebase before writing any code.

---

## 2 — Read raw data files

**Prompt (paraphrased):**
> Read `api/data/catalogue-items.json`, `api/data/fx.json`, and `api/data/suppliers.json` in full.

**Purpose:** Identify edge cases in the seed data — specifically the CHF cost (item i012), the margin-100 item (i014), the deleted supplier (s08), and the STOPPED supplier (s06).

---

## 3 — Implementation

**Prompt (the README task description, verbatim, plus):**
> Do this all and push back code.

**Purpose:** Implement the full pricing feature: `api/src/pricing.ts`, updated routes (GET enrichment + POST /import), tests, frontend type/UI updates, NOTES.md, and PROMPTS.md.

The implementation was done in one pass. All code was written by the LLM and reviewed by the developer. Every part of the solution is understood and can be explained:

- `convertCurrency`: divides by the source rate, multiplies by the target rate, using EUR as the pivot.
- `computeItemPrice`: applies the margin formula verbatim from the spec.
- `findMarketMaker`: filters eligible items, then uses `reduce` to pick the best by tier then EUR price.
- `computePublishedPrices`: picks the relevant entities (all for supplier items, own entity for customer items), converts the market-maker price into each entity's currency.
- `enrichItems`: precomputes market makers per product, then maps over the items to attach `prices` and `isMarketMaker`.
- `POST /import`: validates input, finds or creates the supplier item, writes to disk.
