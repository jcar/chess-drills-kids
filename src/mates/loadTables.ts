// Fetches the checkmate tables (one of the app's own files, saved for offline use like the
// rest) in a way that gets past a frozen connection: see net/download.ts.

import url from "../generated/mateTables.json?url";
import { downloadUntil } from "../net/download.ts";
import { haveTables, setTables } from "./table.ts";

/** Resolves once the tables are there, or when `over` says nobody is waiting any more. */
export async function loadTables(over: () => boolean): Promise<void> {
  if (haveTables()) return;
  const file = await downloadUntil(url, over);
  if (file) setTables(JSON.parse(await file.text()));
}
