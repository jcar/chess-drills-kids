import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { download, forgetFrozen, STALL_MS } from "../download.ts";

type Init = RequestInit | undefined;
const separate = (init: Init) => init?.credentials === "omit";
/** A body that sends `chunks`, one every `gapMs`, and then ends or freezes. */
const body = (chunks: string[], gapMs = 0, freeze = false) =>
  new ReadableStream<Uint8Array>({
    async start(c) {
      for (const s of chunks) {
        if (gapMs) await new Promise((r) => setTimeout(r, gapMs));
        c.enqueue(new TextEncoder().encode(s));
      }
      if (!freeze) c.close();
    },
  });

describe("downloading the app's own files", () => {
  let calls: Init[] = [];
  const serve = (answer: (init: Init) => Response | Promise<Response>) =>
    vi.stubGlobal("fetch", (_: string, init: Init) => {
      calls.push(init);
      return Promise.resolve(answer(init));
    });
  beforeEach(() => {
    calls = [];
    forgetFrozen();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("fetches a file the usual way when that works", async () => {
    serve(() => new Response(body(["ab", "cd"])));
    expect(await (await download("/a"))!.text()).toBe("abcd");
    expect(calls).toHaveLength(1);
    expect(separate(calls[0])).toBe(false);
  });

  it("uses a separate connection when the file freezes partway, and stays on it", async () => {
    serve((init) => new Response(separate(init) ? body(["whole"]) : body(["wh"], 0, true)));
    const got = download("/a");
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(await (await got)!.text()).toBe("whole");
    expect(calls.map(separate)).toEqual([false, true]);
    expect(await (await download("/b"))!.text()).toBe("whole");
    expect(calls.map(separate)).toEqual([false, true, true]);
  });

  it("goes back to the usual connection when the separate one freezes later", async () => {
    let bad = false; // which connection is frozen: the usual one, then the separate one
    serve((init) => new Response(separate(init) === bad ? body(["wh"], 0, true) : body(["whole"])));
    const first = download("/a");
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(await (await first)!.text()).toBe("whole");
    bad = true;
    const second = download("/b").catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(await second).toContain("stalled");
    expect(await (await download("/b"))!.text()).toBe("whole");
    expect(calls.map(separate)).toEqual([false, true, true, false]);
  });

  it("does the same when no answer comes at all", async () => {
    serve((init) => (separate(init) ? new Response(body(["whole"])) : new Promise<Response>(() => {})));
    const got = download("/a");
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(await (await got)!.text()).toBe("whole");
  });

  it("leaves a slow connection alone while it moves", async () => {
    serve(() => new Response(body(["a", "b", "c", "d"], STALL_MS - 500)));
    const got = download("/a");
    await vi.advanceTimersByTimeAsync(STALL_MS * 4);
    expect(await (await got)!.text()).toBe("abcd");
    expect(calls).toHaveLength(1);
  });

  it("gives null for a missing file, and throws when nothing gets through", async () => {
    serve(() => new Response("no", { status: 404 }));
    expect(await download("/a")).toBeNull();
    serve(() => new Promise<Response>(() => {}));
    const got = download("/a").catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(STALL_MS * 2);
    expect(await got).toContain("stalled");
  });
});
