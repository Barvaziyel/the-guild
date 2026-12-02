/**
 * The one purchase (§16, 3.26.0): *Follow the signal*, a one-time unlock that lets Haven go on after the broadcast.
 * It belongs to the player's Google account, not to a save, so once bought every Depot on the phone has it, a new one
 * included. Plain TypeScript, tested in Node; the Google Play side is `play-billing.ts`.
 */
import type { KeyValueStore } from './persist.ts';

/** The product's id in the Play Console: a one-time (non-consumable) in-app product. */
export const UNLOCK_PRODUCT = 'follow_the_signal';

/** Kept on the phone once the unlock is known to be bought, so it holds offline. */
export const OWNED_KEY = 'the-guild:owned';

export type BuyResult = 'bought' | 'pending' | 'cancelled' | 'failed';

export interface Shop {
  /** Google Play, or the stand-in a build without a Play listing uses (the unlock is free there). */
  kind: 'play' | 'standin';
  /** The price as the store shows it ("$1.00", "₪3.90"), or undefined when it can't be had. */
  price(): Promise<string | undefined>;
  /** Whether it's bought: asks the store when it can, else what the phone last knew. */
  owned(): Promise<boolean>;
  buy(): Promise<BuyResult>;
  /** Asks the store again for what this account bought. True when the unlock is among it. */
  restore(): Promise<boolean>;
}

/** A purchase as Google Play reports it, as much of it as this needs. */
export interface PlayPurchase {
  productIdentifier: string;
  /** "1" bought, "0" waiting on the payment (cash at a shop, say). */
  purchaseState?: string;
  isAcknowledged?: boolean;
  purchaseToken?: string;
}

/** What `play-billing.ts` gives this: the plugin's calls, so the logic here can be tested with a stand-in. */
export interface Billing {
  price(product: string): Promise<string | undefined>;
  purchases(): Promise<PlayPurchase[]>;
  buy(product: string): Promise<PlayPurchase>;
  acknowledge(token: string): Promise<void>;
}

/** The code the plugin rejects with: `USER_CANCELED`, `PURCHASE_PENDING`, `ITEM_ALREADY_OWNED`... */
export function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/** Bought, and paid for. A purchase still waiting on its payment isn't. */
export function isBought(p: PlayPurchase | undefined): boolean {
  return !!p && p.productIdentifier === UNLOCK_PRODUCT && (p.purchaseState === undefined || p.purchaseState === '1');
}

/** Google Play: real money. Google refunds a purchase not acknowledged within three days, so each check acknowledges. */
export function playShop(billing: Billing, kv: KeyValueStore): Shop {
  const remember = (owned: boolean): boolean => {
    try {
      if (owned) kv.setItem(OWNED_KEY, '1');
      else kv.removeItem(OWNED_KEY);
    } catch {
      // Not kept: asked again next time.
    }
    return owned;
  };
  const check = async (): Promise<boolean> => {
    const mine = (await billing.purchases()).filter((p) => p.productIdentifier === UNLOCK_PRODUCT);
    for (const p of mine) {
      if (isBought(p) && p.isAcknowledged === false && p.purchaseToken) await billing.acknowledge(p.purchaseToken).catch(() => undefined);
    }
    return remember(mine.some(isBought));
  };
  return {
    kind: 'play',
    price: () => billing.price(UNLOCK_PRODUCT).catch(() => undefined),
    async owned() {
      try {
        return await check();
      } catch {
        // Offline, or the store is busy: what the phone last knew.
        return kv.getItem(OWNED_KEY) === '1';
      }
    },
    async buy() {
      try {
        const p = await billing.buy(UNLOCK_PRODUCT);
        if (p.purchaseState === '0') return 'pending';
        if (!isBought(p)) return 'failed';
        if (p.isAcknowledged === false && p.purchaseToken) await billing.acknowledge(p.purchaseToken).catch(() => undefined);
        remember(true);
        return 'bought';
      } catch (e) {
        const code = errorCode(e);
        if (code === 'USER_CANCELED') return 'cancelled';
        if (code === 'PURCHASE_PENDING') return 'pending';
        // Bought before, on this account: it only needed asking.
        if (code === 'ITEM_ALREADY_OWNED') return (await check().catch(() => false)) ? 'bought' : 'failed';
        return 'failed';
      }
    },
    async restore() {
      try {
        return await check();
      } catch {
        return false;
      }
    },
  };
}

/** The stand-in: no store to ask, so following the signal costs nothing (a sideloaded build, or a browser). */
export function standinShop(kv: KeyValueStore): Shop {
  const owned = async (): Promise<boolean> => kv.getItem(OWNED_KEY) === '1';
  return {
    kind: 'standin',
    price: async () => undefined,
    owned,
    async buy() {
      try {
        kv.setItem(OWNED_KEY, '1');
      } catch {
        // Not kept: this Depot is open all the same.
      }
      return 'bought';
    },
    restore: owned,
  };
}

/** What a try at buying says, when it says anything. */
export function buyNote(result: BuyResult): string | undefined {
  if (result === 'pending') return 'Waiting on the payment. Haven opens once it goes through.';
  if (result === 'failed') return 'The store didn’t answer. Try again in a moment.';
  return undefined;
}

/** The price on the button: the store's, or *Free* in a build without one. */
export function priceLabel(shop: Pick<Shop, 'kind'>, price: string | undefined): string | undefined {
  if (shop.kind === 'standin') return 'Free';
  return price;
}
