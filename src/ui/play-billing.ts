/**
 * Google Play Billing (§16, 3.26.0), through `@capgo/native-purchases`: only what `purchase.ts` needs. Used only in a
 * build for the store (`VITE_STORE=play`); any other build uses the stand-in and never loads the plugin.
 */
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import type { Billing } from './purchase.ts';

export function playBilling(): Billing {
  return {
    async price(product) {
      const { products } = await NativePurchases.getProducts({ productIdentifiers: [product], productType: PURCHASE_TYPE.INAPP });
      return products[0]?.priceString;
    },
    async purchases() {
      const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP });
      return purchases;
    },
    buy: (product) => NativePurchases.purchaseProduct({ productIdentifier: product, productType: PURCHASE_TYPE.INAPP, quantity: 1 }),
    acknowledge: (token) => NativePurchases.acknowledgePurchase({ purchaseToken: token }),
  };
}
