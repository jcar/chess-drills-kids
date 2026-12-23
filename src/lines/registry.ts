// Every voice line outside the opening plugins. The voice build (scripts/assets)
// and `npm run validate` read this list, so a feature folder with its own lines
// (warm-ups, parent prompts…) adds its array here.
import type { VoiceLine } from "../plugins/types.ts";
import { ALL_THREAT_LINES } from "../engine/ThreatTranslator.ts";
import { CORE_LINES } from "./core.ts";
import { MATE_LINES } from "./mates.ts";
import { PROGRESS_LINES } from "./progress.ts";
import { TACTIC_LINES } from "./tactics.ts";
import { WARMUP_LINES } from "./warmups.ts";
import { WHY_LINES } from "./why.ts";

export const APP_LINES: VoiceLine[] = [...CORE_LINES, ...ALL_THREAT_LINES, ...WARMUP_LINES, ...PROGRESS_LINES, ...WHY_LINES, ...MATE_LINES, ...TACTIC_LINES];
