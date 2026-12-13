// Plugin discovery for Node scripts. The app uses import.meta.glob
// (src/plugins/registry.ts); scripts read the same folders directly, so adding
// an opening folder is still the only step.

import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { OpeningPlugin } from "../../src/plugins/types.ts";

const DIR = "src/plugins/openings";

export async function loadPlugins(): Promise<OpeningPlugin[]> {
  const out: OpeningPlugin[] = [];
  for (const name of readdirSync(DIR).sort()) {
    const index = join(DIR, name, "index.ts");
    if (!existsSync(index)) continue;
    const mod = (await import(pathToFileURL(resolve(index)).href)) as { default: OpeningPlugin };
    out.push(mod.default);
  }
  return out.sort((a, b) => a.order - b.order);
}
