import { Router } from 'express';
import { findAll, getById, getEntities, getFx, insertOne, updateOne } from '../db';
import { computePublishedPrices, findMarketMaker } from '../pricing';
import type { CatalogueItem } from '../types';

export const catalogueItemsRouter = Router();

const EDITABLE_FIELDS = ['quantity', 'cost', 'margin', 'disabled', 'entity'] as const;

/**
 * Enrich a subset of items with pricing data.
 * Market makers are always computed from ALL non-deleted items for each product,
 * so prices stay correct even when only a filtered subset is returned.
 */
function enrichItems(items: CatalogueItem[]) {
  const allItems = findAll('catalogue-items').filter(item => !item.deletedAt);
  const products = findAll('products');
  const suppliers = findAll('suppliers');
  const customers = findAll('customers');
  const entities = getEntities();
  const { rates } = getFx();

  // Precompute the market maker for every product that appears in `items`.
  const productIds = new Set(items.map(i => i.productId));
  const marketMakerByProduct = new Map<string, CatalogueItem | null>();
  for (const productId of productIds) {
    const productItems = allItems.filter(i => i.productId === productId);
    marketMakerByProduct.set(productId, findMarketMaker(productItems, suppliers, rates));
  }

  return items.map(item => {
    const marketMaker = marketMakerByProduct.get(item.productId) ?? null;
    return {
      ...item,
      product: products.find(p => p._id === item.productId) ?? null,
      supplier: suppliers.find(s => s._id === item.supplierId) ?? null,
      customer: customers.find(c => c._id === item.customerId) ?? null,
      prices: computePublishedPrices(item, marketMaker, entities, rates),
      isMarketMaker: marketMaker?._id === item._id,
    };
  });
}

// GET /api/catalogue-items
catalogueItemsRouter.get('/', (req, res) => {
  const items = findAll('catalogue-items').filter(item => !item.deletedAt);
  const productId = req.query.productId;
  const filtered = productId ? items.filter(item => item.productId === productId) : items;
  res.json(enrichItems(filtered));
});

// PATCH /api/catalogue-items/:id
catalogueItemsRouter.patch('/:id', (req, res) => {
  const item = getById('catalogue-items', req.params.id);
  if (!item || item.deletedAt) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const patch: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in req.body) {
      patch[field] = req.body[field];
    }
  }

  if (patch.entity && !['UK', 'US'].includes(patch.entity as string)) {
    res.status(400).json({ error: 'Unknown entity' });
    return;
  }

  const updated = updateOne('catalogue-items', item._id, patch as Partial<CatalogueItem>);
  if (!updated) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const [enriched] = enrichItems([updated]);
  res.json(enriched);
});

/**
 * POST /api/catalogue-items/import
 *
 * Accept a supplier price list. Each row must have:
 *   - productId: string
 *   - supplierId: string
 *   - cost: { amount: number, currencyCode: string }
 *   - quantity: number (>= 0)
 *
 * If a non-deleted supplier item already exists for the same
 * (productId, supplierId) pair, it is updated. Otherwise a new item is created.
 *
 * Response: { created: number, updated: number, items: CatalogueItem[] }
 */
catalogueItemsRouter.post('/import', (req, res) => {
  const { rows } = (req.body ?? {}) as { rows?: unknown };
console.log(rows,'rows____________')
  if (!Array.isArray(rows)) {
    res.status(400).json({ error: '`rows` must be an array' });
    return;
  }

  const products = findAll('products');
  const suppliers = findAll('suppliers');

  const created: CatalogueItem[] = [];
  const updated: CatalogueItem[] = [];

  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      res.status(400).json({ error: 'Each row must be an object' });
      return;
    }

    const { productId, supplierId, cost, quantity } = row as Record<string, unknown>;

    if (typeof productId !== 'string' || typeof supplierId !== 'string') {
      res.status(400).json({ error: 'Each row must have productId and supplierId as strings' });
      return;
    }

    if (
      !cost ||
      typeof cost !== 'object' ||
      typeof (cost as Record<string, unknown>).amount !== 'number' ||
      typeof (cost as Record<string, unknown>).currencyCode !== 'string'
    ) {
      res.status(400).json({ error: 'Each row must have cost.amount (number) and cost.currencyCode (string)' });
      return;
    }

    if (typeof quantity !== 'number' || quantity < 0) {
      res.status(400).json({ error: 'Each row must have a non-negative numeric quantity' });
      return;
    }

    const product = products.find(p => p._id === productId && !p.deletedAt);
    if (!product) {
      res.status(422).json({ error: `Product not found: ${productId}` });
      return;
    }

    const supplier = suppliers.find(s => s._id === supplierId && !s.deletedAt);
    if (!supplier) {
      res.status(422).json({ error: `Supplier not found: ${supplierId}` });
      return;
    }

    // Re-read on each iteration so rows earlier in the same batch are visible.
    const existing = findAll('catalogue-items').find(
      i => i.productId === productId && i.supplierId === supplierId && !i.deletedAt
    );

    if (existing) {
      const result = updateOne('catalogue-items', existing._id, {
        cost: cost as CatalogueItem['cost'],
        quantity,
      });
      if (result) updated.push(result);
    } else {
      const now = new Date().toISOString();
      const newItem: CatalogueItem = {
        _id: `ci_${crypto.randomUUID()}`,
        createdAt: now,
        createdBy: { id: 'system', name: 'Import' },
        updatedAt: now,
        deletedAt: null,
        productId,
        supplierId,
        customerId: null,
        entity: null,
        quantity,
        cost: cost as CatalogueItem['cost'],
        margin: null,
        disabled: false,
      };
      insertOne('catalogue-items', newItem);
      created.push(newItem);
    }
  }

  res.json({ created: created.length, updated: updated.length, items: [...created, ...updated] });
});
