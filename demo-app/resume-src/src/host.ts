/** Callbacks supplied by the host page when the module is mounted (see mount.tsx). */
let onHome: (() => void) | null = null;

export function configureHost(opts: { onHome?: () => void }) {
  onHome = opts.onHome ?? null;
}

/** Returns the host's "go to the app home page" handler, or null when the host didn't provide one. */
export function getHomeHandler(): (() => void) | null {
  return onHome;
}
