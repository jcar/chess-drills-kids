// Which build of the app this is. The number is the count of commits on main (so it goes
// up by one or more with every release), baked in by vite.config.ts with the commit's short
// id and date. The same three facts are written to version.json beside the app, which is
// how a running app learns the number of an update that is on its way.

export interface BuildInfo {
  /** Release number: commits on main. 0 when built outside git. */
  n: number;
  /** Short commit id. */
  sha: string;
  /** ISO date of the commit. */
  date: string;
}

/** Replaced at build time by vite.config.ts (`define`). */
declare const __APP_BUILD__: BuildInfo;

export const BUILD: BuildInfo = __APP_BUILD__;

export const versionLabel = (b: Pick<BuildInfo, "n">) => (b.n > 0 ? `Version ${b.n}` : "Development build");

/** "Dec 22, 2026" (in the device's language); empty for a date that does not parse. */
export function buildDate(b: Pick<BuildInfo, "date">): string {
  const d = new Date(b.date);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** A version.json body, if it is one. */
export function parseBuildInfo(raw: unknown): BuildInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.n !== "number" || !Number.isFinite(r.n) || typeof r.sha !== "string" || typeof r.date !== "string") return null;
  return { n: r.n, sha: r.sha, date: r.date };
}
