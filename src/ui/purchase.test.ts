import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { memoryStore } from './persist.ts';
import { OWNED_KEY, UNLOCK_PRODUCT, buyNote, isBought, playShop, priceLabel, standinShop, type Billing, type PlayPurchase } from './purchase.ts';

/** Google Play, played by the test: what it holds, what buying does, and what got acknowledged. */
function fakePlay(opts: { held?: PlayPurchase[]; buy?: () => PlayPurchase; offline?: boolean } = {}) {
  const acknowledged: string[] = [];
  const held = opts.held ?? [];
  const billing: Billing = {
    price: async () => '$1.00',
    purchases: async () => {
      if (opts.offline) throw new Error('offline');
      return held;
    },
    buy: async () => {
      const p = opts.buy!();
      held.push(p);
      return p;
    },
    acknowledge: async (token) => {
      acknowledged.push(token);
    },
  };
  return { billing, acknowledged };
}

const bought = (extra: Partial<PlayPurchase> = {}): PlayPurchase => ({ productIdentifier: UNLOCK_PRODUCT, purchaseState: '1', isAcknowledged: true, purchaseToken: 't1', ...extra });
const playError = (code: string) => Object.assign(new Error(code), { code });

describe('the unlock (§16, 3.26.0)', () => {
  test('the stand-in gives it for nothing, and remembers', async () => {
    const kv = memoryStore();
    const shop = standinShop(kv);
    assert.equal(await shop.owned(), false);
    assert.equal(priceLabel(shop, await shop.price()), 'Free');
    assert.equal(await shop.buy(), 'bought');
    assert.equal(await standinShop(kv).owned(), true);
  });

  test('Google Play: bought, and acknowledged so it isn’t refunded', async () => {
    const kv = memoryStore();
    const { billing, acknowledged } = fakePlay({ buy: () => bought({ isAcknowledged: false, purchaseToken: 'new' }) });
    const shop = playShop(billing, kv);
    assert.equal(await shop.owned(), false);
    assert.equal(priceLabel(shop, await shop.price()), '$1.00');
    assert.equal(await shop.buy(), 'bought');
    assert.deepEqual(acknowledged, ['new']);
    assert.equal(kv.getItem(OWNED_KEY), '1');
  });

  test('a payment still waiting isn’t bought; once it goes through, the next check opens it and acknowledges it', async () => {
    const kv = memoryStore();
    const held = [bought({ purchaseState: '0', isAcknowledged: false, purchaseToken: 'cash' })];
    assert.equal(isBought(held[0]), false);
    const { billing, acknowledged } = fakePlay({ held });
    const shop = playShop(billing, kv);
    assert.equal(await shop.owned(), false);
    held[0] = { ...held[0]!, purchaseState: '1' };
    assert.equal(await shop.owned(), true);
    assert.deepEqual(acknowledged, ['cash']);
  });

  test('backing out, waiting on cash, owning it already, or the store not answering', async () => {
    const kv = memoryStore();
    const answers: Record<string, string> = { USER_CANCELED: 'cancelled', PURCHASE_PENDING: 'pending', SERVICE_UNAVAILABLE: 'failed' };
    for (const [code, result] of Object.entries(answers)) {
      const { billing } = fakePlay({
        buy: () => {
          throw playError(code);
        },
      });
      assert.equal(await playShop(billing, kv).buy(), result, code);
    }
    const { billing } = fakePlay({
      held: [bought()],
      buy: () => {
        throw playError('ITEM_ALREADY_OWNED');
      },
    });
    assert.equal(await playShop(billing, kv).buy(), 'bought');
    assert.equal(buyNote('cancelled'), undefined);
    assert.match(buyNote('pending')!, /Waiting on the payment/);
    assert.match(buyNote('failed')!, /didn’t answer/);
  });

  test('offline, it holds what the phone last knew; a refund takes it away at the next check', async () => {
    const kv = memoryStore();
    const online = fakePlay({ held: [bought()] });
    assert.equal(await playShop(online.billing, kv).owned(), true);
    assert.equal(await playShop(fakePlay({ offline: true }).billing, kv).owned(), true);
    assert.equal(await playShop(fakePlay({ held: [] }).billing, kv).owned(), false);
    assert.equal(await playShop(fakePlay({ offline: true }).billing, kv).owned(), false);
  });

  test('restore finds it on the account, and says when there is none', async () => {
    assert.equal(await playShop(fakePlay({ held: [bought()] }).billing, memoryStore()).restore(), true);
    assert.equal(await playShop(fakePlay({ held: [] }).billing, memoryStore()).restore(), false);
    assert.equal(await playShop(fakePlay({ offline: true }).billing, memoryStore()).restore(), false);
  });
});
