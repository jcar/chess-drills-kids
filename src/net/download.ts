// Fetches one of the app's own files whole. On a first visit the browser's connection to the
// host can freeze: every file on it stops partway, new ones never start, and nothing reports
// it. Asking again on the same connection does not help. A request without credentials goes
// over a separate connection, and that one gets through.

/** How long a file may go without a single new byte before it counts as frozen. */
export const STALL_MS = 4000;

/** Set once the usual connection froze and the separate one worked: use that one from then on. */
let frozen = false;

/** The file; null when the host answers that there is none. Throws when it can't be reached. */
export async function download(url: string): Promise<Blob | null> {
  if (!frozen) {
    try {
      return await attempt(url, {});
    } catch {
      /* frozen or refused: try the separate connection */
    }
  }
  try {
    const got = await attempt(url, { credentials: "omit", cache: "no-store" });
    frozen = true;
    return got;
  } catch (err) {
    // The separate one can freeze as well: the next file tries the usual one first again.
    frozen = false;
    throw err;
  }
}

async function attempt(url: string, init: RequestInit): Promise<Blob | null> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let giveUp: (err: Error) => void;
  const stalled = new Promise<never>((_, reject) => {
    giveUp = reject;
  });
  // Every wait below starts the clock again: a slow connection that moves is left alone.
  const moving = <T>(p: Promise<T>): Promise<T> => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      giveUp(new Error(`stalled: ${url}`));
      stop.abort();
    }, STALL_MS);
    return Promise.race([p, stalled]);
  };
  try {
    const res = await moving(fetch(url, { ...init, signal: stop.signal }));
    if (!res.ok) return null;
    if (!res.body) return await moving(res.blob());
    const reader = res.body.getReader();
    const parts: BlobPart[] = [];
    for (;;) {
      const { done, value } = await moving(reader.read());
      if (done) break;
      parts.push(value as BlobPart);
    }
    return new Blob(parts, { type: res.headers.get("content-type") ?? "" });
  } finally {
    clearTimeout(timer);
  }
}

/** Asks again until it has the file, or until `over` says it is not wanted any more (null). */
export async function downloadUntil(url: string, over: () => boolean): Promise<Blob | null> {
  while (!over()) {
    const file = await download(url).catch(() => null);
    if (file) return file;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

/** For tests. */
export function forgetFrozen(): void {
  frozen = false;
}
