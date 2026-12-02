import '@fontsource-variable/big-shoulders-stencil/wght.css';
import '@fontsource-variable/caveat/wght.css';
import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-400-italic.css';
import '@fontsource/atkinson-hyperlegible-next/latin-700.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ServicesContext, type AppServices } from './hooks.ts';
import { isNative, setupNative } from './native.ts';
import { nativeNotifier, webNotifier } from './notify.ts';
import { appDisk } from './files.ts';
import { SAVE_KEY, memoryStore, type KeyValueStore } from './persist.ts';
import { dayStamp, mirrorSaves, reconcileSave, type Disk } from './save-disk.ts';
import { PREFS_KEY, createPrefsStore } from './prefs.ts';
import { createGameStore, randomSeed } from './store.ts';
import { startTour } from './components/TourCard.tsx';
import { SoundSystem } from './audio.ts';
import { playShop, standinShop, type Shop } from './purchase.ts';
import { cloudApi, createCloudSync } from './cloud.ts';
import { CLOUD_URL } from './cloud-url.ts';
import { serialize } from '../engine/index.ts';
import { startLighter } from './look.ts';

/** A build for the store sells the unlock through Google Play (`npm run apk -- --play`); any other has the stand-in. */
const FOR_THE_STORE = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_STORE === 'play';

async function makeShop(kv: KeyValueStore): Promise<Shop> {
  if (!FOR_THE_STORE || !isNative()) return standinShop(kv);
  const { playBilling } = await import('./play-billing.ts');
  return playShop(playBilling(), kv);
}

/** localStorage, or memory if the device won't give us any (the game then warns that it can't save). */
function deviceStorage(): KeyValueStore {
  try {
    const probe = 'the-guild:probe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    const fallback = memoryStore();
    return {
      ...fallback,
      setItem: () => {
        throw new Error('this browser is not letting the game store anything');
      },
    };
  }
}

/**
 * Start the game. In the app the save also lives in a file (3.9.1): before the game loads, a save
 * that only the file still has is put back, and from then on every save is written there too.
 */
async function boot(): Promise<void> {
  window.history.scrollRestoration = 'manual';
  const device = deviceStorage();
  let kv: KeyValueStore = device;
  let disk: Disk | null = null;
  let flush: (() => Promise<void>) | undefined;
  if (isNative()) {
    disk = appDisk();
    const { seq, fileBehind } = await reconcileSave(device, disk);
    const mirror = mirrorSaves(device, disk, { seq, today: () => dayStamp(Date.now()), initial: fileBehind ? device.getItem(SAVE_KEY) : null });
    kv = mirror.kv;
    flush = mirror.flush;
  }
  const storedPrefs = kv.getItem(PREFS_KEY);
  const prefs = createPrefsStore(kv);
  // A new guild starts with the tour.
  const store = createGameStore(kv, { now: () => Date.now(), newSeed: randomSeed, onNewGuild: (state) => startTour(prefs, state, true) });
  // An old phone that hasn't chosen starts on lighter graphics (3.28.0).
  if (startLighter(storedPrefs, (navigator as Navigator & { deviceMemory?: number }).deviceMemory)) prefs.set({ lighter: true });
  const services: AppServices = {
    store,
    prefs,
    notifier: isNative() ? nativeNotifier() : webNotifier(),
    sound: new SoundSystem(),
    disk,
    // On the phone, not in the save: the unlock is the player's, whichever Depot they're playing.
    shop: await makeShop(device),
    // Off until the player turns it on (§16, 3.27.0); the code lives on the phone, not in the save.
    cloud: CLOUD_URL
      ? createCloudSync({
          kv: device,
          api: cloudApi(CLOUD_URL),
          save: () => {
            const snap = store.getSnapshot();
            return snap.status === 'ready' ? serialize(snap.state) : null;
          },
          now: () => Date.now(),
        })
      : null,
  };

  setupNative(services.sound, flush);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ServicesContext.Provider value={services}>
        <App />
      </ServicesContext.Provider>
    </StrictMode>,
  );
}

void boot();
