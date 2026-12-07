import { describe, expect, it } from 'vitest';
import {
  computeItemPrice,
  computePublishedPrices,
  convertCurrency,
  findMarketMaker,
} from '../pricing';
import type { CatalogueItem, EntityConfig, Supplier } from '../types';

// Heads up: PATCH, and any write endpoint you add, writes to api/data. Reset with `git checkout api/data`.
describe('catalogue items API', () => {
  it.todo('add your tests here');
});

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

function makeSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    _id: 's01',
    createdAt: '2024-01-01T00:00:00Z',
    createdBy: { id: 'u01', name: 'Test' },
    updatedAt: '2024-01-01T00:00:00Z',
    deletedAt: null,
    name: 'Test Supplier',
    tier: 0,
    status: 'ACTIVE',
    ...overrides,
  };
}

function makeItem(overrides: Partial<CatalogueItem> = {}): CatalogueItem {
  return {
    _id: 'ci01',
    createdAt: '2024-01-01T00:00:00Z',
    createdBy: { id: 'u01', name: 'Test' },
    updatedAt: '2024-01-01T00:00:00Z',
    deletedAt: null,
    productId: 'p01',
    supplierId: 's01',
    customerId: null,
    entity: null,
    quantity: 10,
    cost: { amount: 100, currencyCode: 'EUR' },
    margin: null,
    disabled: false,
    ...overrides,
  };
}

const FX_RATES = { EUR: 1, GBP: 0.86, USD: 1.08 };

const ENTITIES: EntityConfig[] = [
  { code: 'UK', currencyCode: 'GBP' },
  { code: 'US', currencyCode: 'USD' },
];

// ---------------------------------------------------------------------------
// convertCurrency
// ---------------------------------------------------------------------------

describe('convertCurrency', () => {
  it('returns the same amount when currencies match', () => {
    expect(convertCurrency(100, 'EUR', 'EUR', FX_RATES)).toBe(100);
  });

  it('converts EUR to GBP', () => {
    // 100 / 1 * 0.86 = 86
    expect(convertCurrency(100, 'EUR', 'GBP', FX_RATES)).toBeCloseTo(86);
  });

  it('converts EUR to USD', () => {
    // 100 / 1 * 1.08 = 108
    expect(convertCurrency(100, 'EUR', 'USD', FX_RATES)).toBeCloseTo(108);
  });

  it('converts GBP to USD', () => {
    // 100 / 0.86 * 1.08 ≈ 125.58
    expect(convertCurrency(100, 'GBP', 'USD', FX_RATES)).toBeCloseTo(125.58, 1);
  });

  it('converts USD to EUR', () => {
    // 108 / 1.08 * 1 = 100
    expect(convertCurrency(108, 'USD', 'EUR', FX_RATES)).toBeCloseTo(100);
  });

  it('throws for an unknown source currency', () => {
    expect(() => convertCurrency(100, 'CHF', 'EUR', FX_RATES)).toThrow();
  });

  it('throws for an unknown target currency', () => {
    expect(() => convertCurrency(100, 'EUR', 'CHF', FX_RATES)).toThrow();
  });
});

// ---------------------------------------------------------------------------
// computeItemPrice
// ---------------------------------------------------------------------------

describe('computeItemPrice', () => {
  it('uses margin 5 when margin is null', () => {
    // 95 / (1 - 5/100) = 95 / 0.95 = 100
    const result = computeItemPrice({ amount: 95, currencyCode: 'EUR' }, null);
    expect(result.amount).toBeCloseTo(100);
    expect(result.currencyCode).toBe('EUR');
  });

  it('applies a given positive margin', () => {
    // 90 / (1 - 10/100) = 90 / 0.9 = 100
    const result = computeItemPrice({ amount: 90, currencyCode: 'GBP' }, 10);
    expect(result.amount).toBeCloseTo(100);
    expect(result.currencyCode).toBe('GBP');
  });

  it('applies a negative margin (discount below cost)', () => {
    // 120 / (1 - (-20)/100) = 120 / 1.2 = 100
    const result = computeItemPrice({ amount: 120, currencyCode: 'EUR' }, -20);
    expect(result.amount).toBeCloseTo(100);
  });

  it('zero margin returns the cost unchanged', () => {
    const result = computeItemPrice({ amount: 50, currencyCode: 'USD' }, 0);
    expect(result.amount).toBeCloseTo(50);
  });

  it('preserves the currency code', () => {
    const result = computeItemPrice({ amount: 100, currencyCode: 'USD' }, 5);
    expect(result.currencyCode).toBe('USD');
  });
});

// ---------------------------------------------------------------------------
// findMarketMaker — eligibility
// ---------------------------------------------------------------------------

describe('findMarketMaker — eligibility', () => {
  it('returns null when there are no items', () => {
    expect(findMarketMaker([], [], FX_RATES)).toBeNull();
  });

  it('returns null when the only item has quantity 0', () => {
    expect(findMarketMaker([makeItem({ quantity: 0 })], [makeSupplier()], FX_RATES)).toBeNull();
  });

  it('returns null when the only item is deleted', () => {
    expect(
      findMarketMaker(
        [makeItem({ deletedAt: '2024-01-02T00:00:00Z' })],
        [makeSupplier()],
        FX_RATES
      )
    ).toBeNull();
  });

  it('returns null when the only item is disabled', () => {
    expect(findMarketMaker([makeItem({ disabled: true })], [makeSupplier()], FX_RATES)).toBeNull();
  });

  it('returns null when the only item has no cost', () => {
    expect(findMarketMaker([makeItem({ cost: null })], [makeSupplier()], FX_RATES)).toBeNull();
  });

  it('returns null when the supplier is STOPPED', () => {
    expect(
      findMarketMaker([makeItem()], [makeSupplier({ status: 'STOPPED' })], FX_RATES)
    ).toBeNull();
  });

  it('returns null when the supplier is deleted', () => {
    expect(
      findMarketMaker(
        [makeItem()],
        [makeSupplier({ deletedAt: '2024-01-02T00:00:00Z' })],
        FX_RATES
      )
    ).toBeNull();
  });

  it('returns null for a customer item (no supplierId)', () => {
    expect(
      findMarketMaker([makeItem({ supplierId: null, customerId: 'c01' })], [], FX_RATES)
    ).toBeNull();
  });

  it('returns the single eligible item', () => {
    const item = makeItem();
    const result = findMarketMaker([item], [makeSupplier()], FX_RATES);
    expect(result?._id).toBe('ci01');
  });
});

// ---------------------------------------------------------------------------
// findMarketMaker — selection rules
// ---------------------------------------------------------------------------

describe('findMarketMaker — selection rules', () => {
  it('picks the item with the best (lowest) tier', () => {
    const items = [
      makeItem({ _id: 'ci01', supplierId: 's01', cost: { amount: 200, currencyCode: 'EUR' } }),
      makeItem({ _id: 'ci02', supplierId: 's02', cost: { amount: 50, currencyCode: 'EUR' } }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: 1 }),
      makeSupplier({ _id: 's02', tier: 0 }), // better tier
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('ci02');
  });

  it('breaks a tier tie with the lower price (same currency)', () => {
    const items = [
      makeItem({ _id: 'ci01', supplierId: 's01', cost: { amount: 100, currencyCode: 'EUR' } }),
      makeItem({ _id: 'ci02', supplierId: 's02', cost: { amount: 90, currencyCode: 'EUR' } }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: 0 }),
      makeSupplier({ _id: 's02', tier: 0 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('ci02');
  });

  it('breaks a tier tie comparing prices in EUR across currencies', () => {
    // ci01: GBP 95 → EUR 95/0.86 ≈ 110.47, price ÷ 0.95 ≈ 116.28 EUR
    // ci02: EUR 100, price ÷ 0.95 ≈ 105.26 EUR  → ci02 is cheaper
    const items = [
      makeItem({ _id: 'ci01', supplierId: 's01', cost: { amount: 95, currencyCode: 'GBP' } }),
      makeItem({ _id: 'ci02', supplierId: 's02', cost: { amount: 100, currencyCode: 'EUR' } }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: 0 }),
      makeSupplier({ _id: 's02', tier: 0 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('ci02');
  });

  it('treats null tier as worse than any numeric tier', () => {
    // ci01 has null tier but far cheaper; ci02 has tier 3 but more expensive
    const items = [
      makeItem({ _id: 'ci01', supplierId: 's01', cost: { amount: 1, currencyCode: 'EUR' } }),
      makeItem({ _id: 'ci02', supplierId: 's02', cost: { amount: 999, currencyCode: 'EUR' } }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: null }),
      makeSupplier({ _id: 's02', tier: 3 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('ci02');
  });

  it('ignores ineligible items when selecting among multiple', () => {
    const items = [
      makeItem({ _id: 'ci01', supplierId: 's01', quantity: 0 }), // ineligible
      makeItem({ _id: 'ci02', supplierId: 's02', cost: { amount: 50, currencyCode: 'EUR' } }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: 0 }),
      makeSupplier({ _id: 's02', tier: 1 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('ci02');
  });
});

// ---------------------------------------------------------------------------
// computePublishedPrices
// ---------------------------------------------------------------------------

describe('computePublishedPrices', () => {
  it('returns empty array when there is no market maker', () => {
    expect(computePublishedPrices(makeItem(), null, ENTITIES, FX_RATES)).toEqual([]);
  });

  it('publishes a supplier item in all entities', () => {
    const item = makeItem({ supplierId: 's01', customerId: null });
    const mm = makeItem({ cost: { amount: 95, currencyCode: 'EUR' }, margin: null });
    const prices = computePublishedPrices(item, mm, ENTITIES, FX_RATES);
    expect(prices).toHaveLength(2);
    expect(prices.map(p => p.entity)).toContain('UK');
    expect(prices.map(p => p.entity)).toContain('US');
  });

  it('publishes a customer item only in its own entity', () => {
    const item = makeItem({ supplierId: null, customerId: 'c01', entity: 'UK' });
    const mm = makeItem({ cost: { amount: 95, currencyCode: 'EUR' }, margin: null });
    const prices = computePublishedPrices(item, mm, ENTITIES, FX_RATES);
    expect(prices).toHaveLength(1);
    expect(prices[0].entity).toBe('UK');
  });

  it('converts the market maker price to each entity currency', () => {
    const item = makeItem({ supplierId: 's01' });
    // mm cost EUR 95, margin null → 5 → price = 95/0.95 = 100 EUR
    const mm = makeItem({ cost: { amount: 95, currencyCode: 'EUR' }, margin: null });
    const prices = computePublishedPrices(item, mm, ENTITIES, FX_RATES);

    const uk = prices.find(p => p.entity === 'UK')!;
    const us = prices.find(p => p.entity === 'US')!;

    expect(uk.price.currencyCode).toBe('GBP');
    expect(uk.price.amount).toBeCloseTo(86); // 100 EUR → 86 GBP

    expect(us.price.currencyCode).toBe('USD');
    expect(us.price.amount).toBeCloseTo(108); // 100 EUR → 108 USD
  });

  it('skips entities whose currency is not in the FX table', () => {
    // Market maker cost is in CHF, which is not in FX_RATES
    const item = makeItem({ supplierId: 's01' });
    const mm = makeItem({ cost: { amount: 150, currencyCode: 'CHF' }, margin: null });
    const prices = computePublishedPrices(item, mm, ENTITIES, FX_RATES);
    expect(prices).toHaveLength(0);
  });

  it('returns empty array for a customer item with null entity', () => {
    // entity is null so no entities match
    const item = makeItem({ supplierId: null, customerId: 'c01', entity: null });
    const mm = makeItem({ cost: { amount: 95, currencyCode: 'EUR' }, margin: null });
    const prices = computePublishedPrices(item, mm, ENTITIES, FX_RATES);
    expect(prices).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Seed-data integration: spot-check a few known market makers
// ---------------------------------------------------------------------------

describe('findMarketMaker — seed data spot checks', () => {
  /**
   * p01 eligible suppliers: s01 (tier 0), s02 (tier 1), s04 (tier 2), s05 (null).
   * Best tier is 0 → s01 → item i001.
   */
  it('p01: market maker is from supplier s01 (tier 0)', () => {
    const items: CatalogueItem[] = [
      makeItem({ _id: 'i001', supplierId: 's01', cost: { amount: 120, currencyCode: 'EUR' }, margin: null, quantity: 24 }),
      makeItem({ _id: 'i002', supplierId: 's02', cost: { amount: 105, currencyCode: 'EUR' }, margin: 5, quantity: 12 }),
      makeItem({ _id: 'i003', supplierId: 's04', cost: { amount: 98, currencyCode: 'EUR' }, margin: null, quantity: 60 }),
      makeItem({ _id: 'i004', supplierId: 's05', cost: { amount: 80, currencyCode: 'GBP' }, margin: null, quantity: 6 }),
      makeItem({ _id: 'i005', supplierId: 's01', cost: { amount: 90, currencyCode: 'EUR' }, margin: null, quantity: 10, deletedAt: '2025-09-10T08:30:00.000Z' }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's01', tier: 0 }),
      makeSupplier({ _id: 's02', tier: 1 }),
      makeSupplier({ _id: 's04', tier: 2 }),
      makeSupplier({ _id: 's05', tier: null }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('i001');
  });

  /**
   * p03: s06 is STOPPED, s01 has quantity 0, s04 item is disabled → no market maker.
   */
  it('p03: no market maker when all eligible paths are blocked', () => {
    const items: CatalogueItem[] = [
      makeItem({ _id: 'i009', supplierId: 's06', cost: { amount: 40, currencyCode: 'EUR' }, quantity: 12 }),
      makeItem({ _id: 'i010', supplierId: 's01', cost: { amount: 45, currencyCode: 'EUR' }, quantity: 0 }),
      makeItem({ _id: 'i011', supplierId: 's04', cost: { amount: 42, currencyCode: 'EUR' }, quantity: 30, disabled: true }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's06', tier: 0, status: 'STOPPED' }),
      makeSupplier({ _id: 's01', tier: 0 }),
      makeSupplier({ _id: 's04', tier: 2 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)).toBeNull();
  });

  /**
   * p08: s08 is deleted → only s02 (tier 1) and s04 (tier 2) are eligible.
   * s02 wins.
   */
  it('p08: market maker is s02 because s08 supplier is deleted', () => {
    const items: CatalogueItem[] = [
      makeItem({ _id: 'i024', supplierId: 's08', cost: { amount: 300, currencyCode: 'EUR' }, quantity: 2 }),
      makeItem({ _id: 'i025', supplierId: 's02', cost: { amount: 330, currencyCode: 'EUR' }, quantity: 2 }),
      makeItem({ _id: 'i026', supplierId: 's04', cost: { amount: 310, currencyCode: 'EUR' }, quantity: 2 }),
    ];
    const suppliers = [
      makeSupplier({ _id: 's08', tier: 0, deletedAt: '2025-09-10T08:30:00.000Z' }),
      makeSupplier({ _id: 's02', tier: 1 }),
      makeSupplier({ _id: 's04', tier: 2 }),
    ];
    expect(findMarketMaker(items, suppliers, FX_RATES)?._id).toBe('i025');
  });
});
