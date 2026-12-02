import { useEffect, useState } from 'react';
import { unlockHaven, type GameState } from '../../engine/index.ts';
import { useAction, useServices } from '../hooks.ts';
import { buyNote, priceLabel } from '../purchase.ts';

/**
 * *Follow the signal* (§16, 3.26.0): on the page after the broadcast and on the Haven tab while Haven waits. A Depot
 * that waits buys the unlock here (Google Play in a build for the store, free in any other); one that doesn't just
 * goes on. `onOpen` runs once Haven is open.
 */
export function FollowSignal({ state, onOpen, className = 'road-page-go' }: { state: GameState; onOpen: () => void; className?: string }) {
  const { shop, sound } = useServices();
  const { act } = useAction();
  const waits = state.locked === true;
  const [price, setPrice] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!waits) return;
    let live = true;
    void shop.price().then((p) => live && setPrice(p));
    return () => {
      live = false;
    };
  }, [waits, shop]);
  const open = (): void => {
    act((s) => unlockHaven(s));
    sound.play({ id: 'reward' });
    onOpen();
  };
  const buy = async (): Promise<void> => {
    if (!waits) return onOpen();
    setBusy(true);
    setNote(undefined);
    const result = await shop.buy();
    setBusy(false);
    if (result === 'bought') open();
    else setNote(buyNote(result));
  };
  const restore = async (): Promise<void> => {
    setBusy(true);
    setNote(undefined);
    const owned = await shop.restore();
    setBusy(false);
    if (owned) open();
    else setNote('Nothing bought on this account yet.');
  };
  const label = waits ? priceLabel(shop, price) : undefined;
  return (
    <>
      <button type="button" className={`btn btn-primary ${className}`} disabled={busy} onClick={() => void buy()}>
        Follow the signal {label && <span className="road-page-price">{label}</span>}
      </button>
      {waits && shop.kind === 'play' && (
        <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => void restore()}>
          Restore purchase
        </button>
      )}
      {note && (
        <p className="follow-note" role="status">
          {note}
        </p>
      )}
    </>
  );
}
