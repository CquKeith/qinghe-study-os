import { desktopBridge } from './desktopBridge';

// ============================================================================
// 青禾学律 · QingHe StudyOS — PWA Service Worker Registration & Update Channel
// ============================================================================

export const SW_UPDATE_AVAILABLE_EVENT = 'qh:sw-update-available';

export interface PwaUpdateEventDetail {
  registration: ServiceWorkerRegistration;
  waitingWorker: ServiceWorker | null;
}

let activeRegistration: ServiceWorkerRegistration | null = null;
let pendingUpdateAvailable = false;
let controllerChangeBound = false;
let isReloadingForUpdate = false;
let hadInitialController = false;

export function isEligibleForPwaServiceWorker(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker) {
    return false;
  }
  if (desktopBridge.isElectron()) {
    return false;
  }
  const protocol = window.location?.protocol ?? '';
  if (protocol === 'file:' || (protocol !== 'https:' && protocol !== 'http:')) {
    return false;
  }
  if (window.location?.hash?.startsWith('#/hud')) {
    return false;
  }
  return true;
}

function notifyUpdateAvailable(registration: ServiceWorkerRegistration): void {
  activeRegistration = registration;
  pendingUpdateAvailable = true;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PwaUpdateEventDetail>(SW_UPDATE_AVAILABLE_EVENT, {
      detail: {
        registration,
        waitingWorker: registration.waiting ?? null,
      },
    })
  );
}

function wireRegistrationUpdateLifecycle(registration: ServiceWorkerRegistration): void {
  activeRegistration = registration;

  if (registration.waiting && navigator.serviceWorker.controller) {
    notifyUpdateAvailable(registration);
  }

  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    if (!installing) return;

    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        notifyUpdateAvailable(registration);
      }
    });
  });
}

async function performRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isEligibleForPwaServiceWorker()) return null;

  hadInitialController = Boolean(navigator.serviceWorker.controller);

  if (!controllerChangeBound) {
    controllerChangeBound = true;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadInitialController || isReloadingForUpdate) return;
      isReloadingForUpdate = true;
      window.location.reload();
    });
  }

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    });
    wireRegistrationUpdateLifecycle(registration);
    return registration;
  } catch {
    // Gracefully ignore registration failures (e.g., private mode / self-signed cert)
    return null;
  }
}

export function registerPwaServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isEligibleForPwaServiceWorker()) {
    return Promise.resolve(null);
  }

  if (typeof document !== 'undefined' && document.readyState === 'complete') {
    return performRegistration();
  }

  return new Promise<ServiceWorkerRegistration | null>((resolve) => {
    window.addEventListener(
      'load',
      () => {
        void performRegistration().then(resolve);
      },
      { once: true }
    );
  });
}

export function hasPendingPwaUpdate(): boolean {
  return pendingUpdateAvailable && Boolean(activeRegistration?.waiting);
}

export function applyPwaUpdate(): boolean {
  const waiting = activeRegistration?.waiting;
  if (!waiting) {
    return false;
  }
  hadInitialController = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export async function checkForPwaUpdate(): Promise<void> {
  if (!activeRegistration) return;
  try {
    await activeRegistration.update();
  } catch {
    // Ignore offline update check error
  }
}

export function resetPwaServiceStateForTests(): void {
  activeRegistration = null;
  pendingUpdateAvailable = false;
  controllerChangeBound = false;
  isReloadingForUpdate = false;
  hadInitialController = false;
}
