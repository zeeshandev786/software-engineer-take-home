export type Money = { amount: number; currencyCode: string }
export type Actor = { id: string; name: string }
export type Entity = 'UK' | 'US'

export type Product = {
  _id: string
  createdAt: string
  createdBy: Actor
  updatedAt: string
  deletedAt: string | null
  name: string
  producer: string
  vintage: number | null
}

export type Supplier = {
  _id: string
  createdAt: string
  createdBy: Actor
  updatedAt: string
  deletedAt: string | null
  name: string
  tier: 0 | 1 | 2 | 3 | null
  status: 'ACTIVE' | 'STOPPED' | 'DORMANT'
}

export type Customer = {
  _id: string
  createdAt: string
  createdBy: Actor
  updatedAt: string
  deletedAt: string | null
  name: string
}

export type PublishedPrice = {
  entity: Entity
  price: Money
}

// Shape returned by GET /api/catalogue-items, with the joined documents.
export type CatalogueItem = {
  _id: string
  createdAt: string
  createdBy: Actor
  updatedAt: string
  deletedAt: string | null
  productId: string
  supplierId: string | null
  customerId: string | null
  entity: Entity | null
  quantity: number
  cost: Money | null
  margin: number | null
  disabled: boolean
  product: Product | null
  supplier: Supplier | null
  customer: Customer | null
  /** Published price in each entity the item is sold in. */
  prices: PublishedPrice[]
  /** True if this item is the market maker for its product. */
  isMarketMaker: boolean
}
