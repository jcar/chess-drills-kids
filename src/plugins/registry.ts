// Finds every installed opening: each folder under ./openings/ with an index.ts
// that default-exports an OpeningPlugin. Nothing else in the app lists openings.

import type { OpeningNode, OpeningPlugin } from "./types.ts";
import { validatePlugin } from "./validate.ts";

const modules = import.meta.glob<{ default: OpeningPlugin }>("./openings/*/index.ts", { eager: true });

export const PLUGINS: OpeningPlugin[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order)
  .map((p) => ({ ...p, nodes: [...p.nodes].sort((a, b) => a.order - b.order) }));

export const PLUGIN_ERRORS: string[] = PLUGINS.flatMap(validatePlugin);
if (PLUGIN_ERRORS.length && import.meta.env.DEV) console.error("Opening plugin problems:\n" + PLUGIN_ERRORS.join("\n"));

export function findPlugin(id: string): OpeningPlugin | undefined {
  return PLUGINS.find((p) => p.id === id);
}

export function findNode(nodeId: string): { plugin: OpeningPlugin; node: OpeningNode } | undefined {
  for (const plugin of PLUGINS) {
    const node = plugin.nodes.find((n) => n.id === nodeId);
    if (node) return { plugin, node };
  }
  return undefined;
}

/** Every world's boss node (belts count crowns on these). */
export const BOSS_NODE_IDS: string[] = PLUGINS.flatMap((p) => p.nodes.filter((n) => n.kind === "boss").map((n) => n.id));
