import type { CatalogueItem, Entity, EntityConfig, Money, Supplier } from './types';

export type PublishedPrice = {
  entity: Entity;
  price: Money;
};

/**
 * Convert an amount from one currency to another.
 * fx.rates gives units of each currency per 1 EUR.
 * Formula: amount / rates[from] * rates[to]
 */
export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>
): number {
  if (from === to) return amount;
  const fromRate = rates[from];
  const toRate = rates[to];
  if (fromRate == null || toRate == null) {
    throw new Error(`Unknown currency in FX rates: ${from} or ${to}`);
  }
  return (amount / fromRate) * toRate;
}

/**
 * Compute the selling price for a supplier item.
 * price = cost.amount / (1 - margin / 100)
 * If margin is null, use 5.
 */
export function computeItemPrice(cost: Money, margin: number | null): Money {
  const m = margin ?? 5;
  return {
    amount: cost.amount / (1 - m / 100),
    currencyCode: cost.currencyCode,
  };
}

/** Tier rank for sorting: null is treated as worst (Infinity). */
function tierRank(tier: 0 | 1 | 2 | 3 | null): number {
  return tier === null ? Infinity : tier;
}

/**
 * Convert a price to EUR for comparison, returning Infinity when the currency
 * is not in the FX table so that items with unknown currencies sort to the end
 * when tier-breaking.
 */
function toEurForComparison(price: Money, rates: Record<string, number>): number {
  try {
    return convertCurrency(price.amount, price.currencyCode, 'EUR', rates);
  } catch {
    return Infinity;
  }
}

/**
 * Find the market maker for a product.
 *
 * Eligible: supplier item, not deleted, not disabled, quantity > 0, has a cost,
 *           and its supplier is ACTIVE (and not deleted).
 *
 * Wins: lowest tier (0 is best, null is last).
 * Tie-break: lowest price converted to EUR.
 */
export function findMarketMaker(
  items: CatalogueItem[],
  suppliers: Supplier[],
  rates: Record<string, number>
): CatalogueItem | null {
  const supplierMap = new Map(suppliers.map(s => [s._id, s]));

  const eligible = items.filter(item => {
    if (!item.supplierId || item.customerId) return false;
    if (item.deletedAt) return false;
    if (item.disabled) return false;
    if (item.quantity <= 0) return false;
    if (!item.cost) return false;
    const supplier = supplierMap.get(item.supplierId);
    return supplier != null && !supplier.deletedAt && supplier.status === 'ACTIVE';
  });

  if (eligible.length === 0) return null;

  return eligible.reduce((best, current) => {
    const supplierBest = supplierMap.get(best.supplierId!)!;
    const supplierCurrent = supplierMap.get(current.supplierId!)!;

    const tierDiff = tierRank(supplierBest.tier) - tierRank(supplierCurrent.tier);
    if (tierDiff < 0) return best;    // best has lower (better) tier
    if (tierDiff > 0) return current; // current has lower tier

    // Same tier — compare prices converted to EUR
    const priceBest = computeItemPrice(best.cost!, best.margin);
    const priceCurrent = computeItemPrice(current.cost!, current.margin);

    const bestEur = toEurForComparison(priceBest, rates);
    const currentEur = toEurForComparison(priceCurrent, rates);

    return currentEur < bestEur ? current : best;
  });
}

/**
 * Compute published prices for one item.
 *
 * - Supplier items: published in every entity.
 * - Customer items: published only in their own entity.
 * - Prices are based on the market maker's price, converted to each entity's currency.
 * - If the market maker's currency is not in the FX table, that entity is skipped
 *   and no price is published for it.
 */
export function computePublishedPrices(
  item: CatalogueItem,
  marketMaker: CatalogueItem | null,
  entities: EntityConfig[],
  rates: Record<string, number>
): PublishedPrice[] {
  if (!marketMaker || !marketMaker.cost) return [];

  const mmPrice = computeItemPrice(marketMaker.cost, marketMaker.margin);

  const relevantEntities = item.customerId
    ? entities.filter(e => e.code === item.entity)
    : entities;

  const prices: PublishedPrice[] = [];
  for (const entityConfig of relevantEntities) {
    try {
      prices.push({
        entity: entityConfig.code,
        price: {
          amount: convertCurrency(mmPrice.amount, mmPrice.currencyCode, entityConfig.currencyCode, rates),
          currencyCode: entityConfig.currencyCode,
        },
      });
    } catch {
      // Skip this entity if the market maker's currency is not in the FX table.
    }
  }
  return prices;
}
