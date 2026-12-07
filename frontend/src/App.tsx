import { useQuery } from '@tanstack/react-query'
import { fetchCatalogueItems } from './api'
import { formatMoney } from './helpers'

function App() {
  const { data: items, isPending, error } = useQuery({
    queryKey: ['catalogue-items'],
    queryFn: fetchCatalogueItems,
  })

  if (isPending) {
    return <p>Loading...</p>
  }
  if (error) {
    return <p>Something went wrong: {error.message}</p>
  }

  return (
    <main>
      <h1>Catalogue items</h1>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Supplier</th>
            <th>Tier</th>
            <th>Customer</th>
            <th>Entity</th>
            <th>Quantity</th>
            <th>Cost</th>
            <th>Margin %</th>
            <th>Disabled</th>
            <th>UK price</th>
            <th>US price</th>
            <th>Market maker</th>
          </tr>
        </thead>
        <tbody>
          {items.map(item => (
            <tr key={item._id}>
              <td>{item.product ? `${item.product.name} ${item.product.vintage ?? ''}` : item.productId}</td>
              <td>{item.supplier?.name ?? '-'}</td>
              <td>{item.supplier?.tier ?? '-'}</td>
              <td>{item.customer?.name ?? '-'}</td>
              <td>{item.entity ?? '-'}</td>
              <td>{item.quantity}</td>
              <td>{formatMoney(item.cost)}</td>
              <td>{item.margin ?? '-'}</td>
              <td>{item.disabled ? 'Yes' : 'No'}</td>
              <td>{formatMoney(item.prices.find(p => p.entity === 'UK')?.price ?? null)}</td>
              <td>{formatMoney(item.prices.find(p => p.entity === 'US')?.price ?? null)}</td>
              <td>{item.isMarketMaker ? 'Yes' : 'No'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}

export default App
