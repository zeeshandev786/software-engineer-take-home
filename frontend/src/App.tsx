
import axios from 'axios';
import React, { useEffect, useState } from 'react';

const App = () => {
  const [catalogueItems, setCatalogueItems] = useState([]);

  console.log(catalogueItems, 'catalogueItems____________');

  useEffect(() => {
    const fetchCatalogueItems = async () => {
      try {
        const payload = {
          rows: [
            {
              productId: 'p01',
              supplierId: 's01',
              cost: { amount: 120, currencyCode: 'EUR' },
              quantity: 24,
            },
            {
              productId: 'p01',
              supplierId: 's02',
              cost: { amount: 105, currencyCode: 'EUR' },
              quantity: 12,
            },
            {
              productId: 'p02',
              supplierId: 's01',
              cost: { amount: 200, currencyCode: 'EUR' },
              quantity: 6,
            },
            {
              productId: 'p02',
              supplierId: 's03',
              cost: { amount: 185, currencyCode: 'EUR' },
              quantity: 10,
            },
            {
              productId: 'p03',
              supplierId: 's04',
              cost: { amount: 42, currencyCode: 'EUR' },
              quantity: 30,
            },
            {
              productId: 'p04',
              supplierId: 's02',
              cost: { amount: 75, currencyCode: 'EUR' },
              quantity: 20,
            },
            {
              productId: 'p04',
              supplierId: 's03',
              cost: { amount: 70, currencyCode: 'EUR' },
              quantity: 15,
            },
            {
              productId: 'p05',
              supplierId: 's01',
              cost: { amount: 160, currencyCode: 'EUR' },
              quantity: 8,
            },
            {
              productId: 'p05',
              supplierId: 's05',
              cost: { amount: 110, currencyCode: 'GBP' },
              quantity: 5,
            },
            {
              productId: 'p06',
              supplierId: 's02',
              cost: { amount: 55, currencyCode: 'EUR' },
              quantity: 40,
            },
            {
              productId: 'p07',
              supplierId: 's04',
              cost: { amount: 90, currencyCode: 'EUR' },
              quantity: 18,
            },
            {
              productId: 'p07',
              supplierId: 's07',
              cost: { amount: 85, currencyCode: 'EUR' },
              quantity: 10,
            },
            {
              productId: 'p08',
              supplierId: 's02',
              cost: { amount: 330, currencyCode: 'EUR' },
              quantity: 2,
            },
            {
              productId: 'p10',
              supplierId: 's01',
              cost: { amount: 45, currencyCode: 'EUR' },
              quantity: 50,
            },
            {
              productId: 'p10',
              supplierId: 's03',
              cost: { amount: 40, currencyCode: 'EUR' },
              quantity: 25,
            },
          ],
        };

        const response = await axios.post(
          '/api/catalogue-items/import',
          payload
        );

        setCatalogueItems(response.data.items);

        console.log(response, 'catalogueItems____________1');
      } catch (error) {
        console.error('Error importing catalogue items:', error);
      }
    };

    fetchCatalogueItems();
  }, []);

  return (
    <div>
      {/* Render catalogue items here */}
    </div>
  );
};

export default App;
