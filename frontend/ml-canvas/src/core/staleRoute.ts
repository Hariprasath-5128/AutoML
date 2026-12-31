const recoveryKey = 'automl:reloaded-entry';

export function isModuleLoadError(error: Error): boolean {
  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message);
}

/** Synchronously checks whether a module error is eligible for one-shot stale-build reload. */
export function canRecoverStaleRoute(error: Error): boolean {
  if (!isModuleLoadError(error)) return false;
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]');
  if (!entry) return false;
  try {
    return sessionStorage.getItem(recoveryKey) !== entry.src;
  } catch {
    return false;
  }
}

/** Reload a stale route once per build, only if the server retired this tab's entry script. */
export async function recoverStaleRoute(error: Error): Promise<boolean> {
  if (!isModuleLoadError(error)) return false;
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]');
  if (!entry) return false;
  const originalUrl = window.location.href;
  try {
    if (sessionStorage.getItem(recoveryKey) === entry.src) return false;
    const response = await fetch(entry.src, { method: 'HEAD', cache: 'no-store' });
    if (response.status !== 404 || window.location.href !== originalUrl) return false;
    sessionStorage.setItem(recoveryKey, entry.src);
    window.location.reload();
    return true;
  } catch {
    // Offline or storage disabled. The error boundary still offers a manual reload.
    return false;
  }
}
