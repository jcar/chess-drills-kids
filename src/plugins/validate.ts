// Structural checks every plugin must pass. Used by the registry at startup (dev
// warnings), the plugin contract tests and `npm run validate`. Pure: no engine.

import { Chess } from "chess.js";
import type { OpeningPlugin, VoiceLine } from "./types.ts";
import { sanList } from "../chess/position.ts";

export const MAX_WORDS = 14;

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Every line a plugin can say. */
export function pluginLines(p: OpeningPlugin): VoiceLine[] {
  return [
    p.introVoice,
    ...p.nodes.flatMap((n) => [
      ...n.blueprintSteps.flatMap((s) => (s.voice ? [s.voice] : [])),
      ...(n.blueprintOutro ? [n.blueprintOutro] : []),
      n.guidedPrompt,
      n.recallPrompt,
      ...(n.extraLines ?? []),
    ]),
  ];
}

/** Problems with one plugin; empty when it's fine. */
export function validatePlugin(p: OpeningPlugin): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${p.id}: ${msg}`);
  if (!/^[a-z0-9-]+$/.test(p.id)) err("id must be kebab-case");
  if (!p.nodes.length) err("has no nodes");

  const ids = new Set<string>();
  for (const n of p.nodes) {
    if (!n.id.startsWith(`${p.id}.`)) err(`node ${n.id} must be namespaced "${p.id}.<name>"`);
    if (ids.has(n.id)) err(`duplicate node id ${n.id}`);
    ids.add(n.id);

    let game: Chess;
    try {
      game = new Chess(n.startingFen);
    } catch {
      err(`${n.id}: invalid startingFen`);
      continue;
    }
    if (n.leadInOpponentMoveSan) {
      if (game.turn() === p.playerColor) err(`${n.id}: lead-in given but it's the player's turn at the start`);
      try {
        game.move(n.leadInOpponentMoveSan);
      } catch {
        err(`${n.id}: illegal lead-in ${n.leadInOpponentMoveSan}`);
      }
    }
    const bp = new Chess(n.startingFen);
    for (const [i, step] of n.blueprintSteps.entries()) {
      try {
        bp.move(step.moveSan);
      } catch {
        err(`${n.id}: blueprint step ${i + 1} (${step.moveSan}) is illegal`);
        break;
      }
    }
    for (const line of n.engineCheckedLines) {
      const g = new Chess(n.startingFen);
      try {
        for (const san of sanList(line)) g.move(san);
      } catch {
        err(`${n.id}: engine-checked line "${line}" is illegal`);
      }
    }
    for (const b of n.opponentBranchBiases ?? []) {
      const g = new Chess(n.startingFen);
      try {
        for (const san of sanList(b.at)) g.move(san);
        for (const san of Object.keys(b.bonusesCp)) new Chess(g.fen()).move(san);
      } catch {
        err(`${n.id}: branch bias at "${b.at}" has an illegal move`);
      }
    }
    if (!n.bossPersonas.length) err(`${n.id}: no boss personas`);
    if (n.stageMoves.guided < 1 || n.stageMoves.recall < 1) err(`${n.id}: stage lengths must be ≥ 1`);
  }

  const voiceIds = new Set<string>();
  for (const l of pluginLines(p)) {
    if (!l.voiceId.startsWith(`${p.id}.`)) err(`voice id ${l.voiceId} must start with "${p.id}."`);
    if (voiceIds.has(l.voiceId) && pluginLines(p).filter((x) => x.voiceId === l.voiceId).some((x) => x.voiceText !== l.voiceText)) err(`voice id ${l.voiceId} used for different texts`);
    voiceIds.add(l.voiceId);
    if (wordCount(l.voiceText) > MAX_WORDS) err(`"${l.voiceText}" has ${wordCount(l.voiceText)} words (max ${MAX_WORDS})`);
    if (/\b[a-h][1-8]\b|\b[KQRBN][a-h]?x?[a-h][1-8]\b|O-O/.test(l.voiceText)) err(`"${l.voiceText}" contains notation; say it in words`);
  }
  return errors;
}
