import { describe, expect, it } from "vitest";
import { INITIAL, ago, newerThan, reduce, statusText, type UpdateEvent, type UpdateState } from "../updateState.ts";
import { BUILD, buildDate, parseBuildInfo, versionLabel } from "../version.ts";

const run = (events: UpdateEvent[], from: UpdateState = INITIAL) => events.reduce(reduce, from);
const T = 1_000_000;
const v = (n: number) => ({ n, sha: "abc1234", date: "2026-12-22T10:00:00-06:00" });

describe("this build's version", () => {
  it("is baked in: a number, a commit and a date", () => {
    expect(Number.isInteger(BUILD.n)).toBe(true);
    expect(BUILD.n).toBeGreaterThan(0);
    expect(BUILD.sha).toMatch(/^[0-9a-f]{7,}$/);
    expect(Number.isNaN(new Date(BUILD.date).getTime())).toBe(false);
  });

  it("reads as words", () => {
    expect(versionLabel(v(37))).toBe("Version 37");
    expect(versionLabel(v(0))).toBe("Development build");
    expect(buildDate(v(37))).toMatch(/2026/);
    expect(buildDate({ date: "nonsense" })).toBe("");
  });

  it("version.json is trusted only when it has the three facts", () => {
    expect(parseBuildInfo(v(38))).toEqual(v(38));
    expect(parseBuildInfo({ ...v(38), extra: 1 })).toEqual(v(38));
    for (const bad of [null, "38", 38, {}, { n: "38", sha: "a", date: "b" }, { n: 38, sha: "a" }, { n: Number.NaN, sha: "a", date: "b" }]) expect(parseBuildInfo(bad)).toBeNull();
  });
});

describe("the updater", () => {
  it("first visit: the app is saved for offline use, then it is quiet", () => {
    const saving = run([{ type: "registered", controlled: false }, { type: "found", first: true, at: T }]);
    expect(saving).toMatchObject({ phase: "saving", savedOffline: false });
    expect(run([{ type: "saved" }], saving)).toMatchObject({ phase: "idle", savedOffline: true });
  });

  it("a page already served from the device counts as saved", () => {
    expect(run([{ type: "registered", controlled: true }])).toMatchObject({ phase: "idle", savedOffline: true });
  });

  it("a check that finds nothing: checking, then up to date with the time", () => {
    const s = run([{ type: "registered", controlled: true }, { type: "check" }]);
    expect(s.phase).toBe("checking");
    expect(run([{ type: "current", at: T }], s)).toMatchObject({ phase: "idle", checkedAt: T });
  });

  it("a check that finds a new version: downloading, named, ready, applying", () => {
    let s = run([{ type: "registered", controlled: true }, { type: "check" }, { type: "found", first: false, at: T }]);
    expect(s.phase).toBe("downloading");
    s = reduce(s, { type: "next", build: v(BUILD.n + 1) });
    expect(newerThan(s, BUILD)?.n).toBe(BUILD.n + 1);
    // The check itself finishing does not take it back to "up to date".
    expect(reduce(s, { type: "current", at: T }).phase).toBe("downloading");
    s = reduce(s, { type: "ready", at: T });
    expect(s).toMatchObject({ phase: "ready", savedOffline: true });
    s = reduce(s, { type: "apply" });
    expect(s.phase).toBe("applying");
  });

  it("once a version is waiting, nothing but applying it changes that", () => {
    const ready = run([{ type: "registered", controlled: true }, { type: "ready", at: T }]);
    for (const e of [{ type: "check" }, { type: "current", at: T }, { type: "offline", at: T }, { type: "error", at: T }, { type: "found", first: false, at: T }, { type: "saved" }] as UpdateEvent[])
      expect(reduce(ready, e).phase, e.type).toBe("ready");
    const applying = reduce(ready, { type: "apply" });
    expect(reduce(applying, { type: "ready", at: T }).phase).toBe("applying");
    // Applying needs something to apply.
    expect(reduce(INITIAL, { type: "apply" }).phase).toBe("idle");
  });

  it("offline or a failed download is said plainly, and a later check starts over", () => {
    const offline = run([{ type: "check" }, { type: "offline", at: T }]);
    expect(offline).toMatchObject({ phase: "offline", checkedAt: T });
    expect(reduce(offline, { type: "check" }).phase).toBe("checking");
    const failed = run([{ type: "found", first: false, at: T }, { type: "error", at: T + 5 }]);
    expect(failed.phase).toBe("error");
    // An error with nothing going on is not news.
    expect(reduce(INITIAL, { type: "error", at: T }).phase).toBe("idle");
  });

  it("with no service worker there is nothing to check", () => {
    const off = reduce(INITIAL, { type: "unsupported" });
    expect(off.phase).toBe("unsupported");
    expect(reduce(off, { type: "check" }).phase).toBe("unsupported");
  });

  it("remembers that the version just changed, until dismissed", () => {
    const s = reduce(INITIAL, { type: "updated", from: 36 });
    expect(s.updatedFrom).toBe(36);
    expect(reduce(s, { type: "dismiss-updated" }).updatedFrom).toBeNull();
  });

  it("a version file that is not newer names nothing", () => {
    expect(newerThan(reduce(INITIAL, { type: "next", build: BUILD }), BUILD)).toBeNull();
    expect(newerThan(INITIAL, BUILD)).toBeNull();
  });

  it("has a plain sentence for every phase", () => {
    const base = { ...INITIAL, checkedAt: T - 5 * 60_000, next: v(BUILD.n + 1) };
    const say = (phase: UpdateState["phase"]) => statusText({ ...base, phase }, BUILD, T);
    expect(say("idle")).toBe("Up to date. Checked 5 minutes ago.");
    expect(say("checking")).toMatch(/Checking/);
    expect(say("downloading")).toBe(`Version ${BUILD.n + 1} is downloading. You can keep playing.`);
    expect(say("ready")).toBe(`Version ${BUILD.n + 1} is ready. Updating takes a second.`);
    expect(statusText({ ...INITIAL, phase: "ready" }, BUILD, T)).toMatch(/^A new version is ready/);
    expect(say("applying")).toBe("Updating…");
    expect(say("offline")).toMatch(/No connection/);
    expect(say("error")).toMatch(/try again/);
    expect(say("saving")).toMatch(/offline/);
    expect(say("unsupported")).toMatch(/Updates are off/);
    expect(statusText(INITIAL, BUILD, T)).toMatch(/latest version/);
  });

  it("says how long ago", () => {
    expect(ago(20_000)).toBe("just now");
    expect(ago(60_000)).toBe("1 minute ago");
    expect(ago(59 * 60_000)).toBe("59 minutes ago");
    expect(ago(60 * 60_000)).toBe("1 hour ago");
    expect(ago(26 * 60 * 60_000)).toBe("1 day ago");
    expect(ago(3 * 24 * 60 * 60_000)).toBe("3 days ago");
  });
});
