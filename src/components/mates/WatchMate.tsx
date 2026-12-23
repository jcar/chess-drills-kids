// Watch: the coach plays the method from the lesson's starting position, saying why the
// first time each reason comes up.

import { useEffect, useRef, useState } from "react";
import type { Square } from "chess.js";
import { sfx } from "../../audio/SoundEngine.ts";
import { speak } from "../../audio/VoiceCoach.ts";
import { seededRng } from "../../game/rng.ts";
import { inCheck, look, play, sqName, toFen, type Pos } from "../../mates/board.ts";
import { defend } from "../../mates/lessons.ts";
import { advise, reasonFor } from "../../mates/method.ts";
import type { DrawableShape, VoiceLine } from "../../plugins/types.ts";
import { ChessgroundBoard } from "../board/ChessgroundBoard.tsx";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_DESTS = new Map();
const NONE: DrawableShape[] = [];

export function WatchMate({ start, intro, onDone }: { start: Pos; intro?: VoiceLine; onDone: () => void }) {
  const [view, setView] = useState<{ p: Pos; turn: "w" | "b"; last?: [Square, Square]; shapes: DrawableShape[] }>({ p: start, turn: "w", shapes: NONE });
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    let on = true;
    void (async () => {
      const rng = seededRng(1);
      const said = new Set<string>();
      await Promise.all([speak(intro), pause(900)]);
      let p = start;
      let last: [Square, Square] | undefined;
      while (on) {
        const m = advise(p);
        if (!m) break;
        const why = reasonFor(p, m);
        const fresh = why && !said.has(why.voiceId) ? why : null;
        if (fresh) said.add(fresh.voiceId);
        setView({ p, turn: "w", last, shapes: [{ orig: sqName(m.from), dest: sqName(m.to), brush: "sapphire" }] });
        await Promise.all([speak(fresh), pause(850)]);
        if (!on) return;
        const n = play(p, m);
        const mate = look(n) === "mate";
        last = [sqName(m.from), sqName(m.to)];
        if (mate) sfx.chime(5);
        else sfx.move();
        setView({ p: n, turn: "b", last, shapes: mate ? [{ orig: sqName(n.bk), brush: "emerald" }] : NONE });
        await pause(mate ? 1600 : 750);
        if (!on) return;
        if (mate) break;
        const to = defend(n, rng);
        last = [sqName(n.bk), sqName(to)];
        p = { ...n, bk: to };
        sfx.move();
        setView({ p, turn: "w", last, shapes: NONE });
        await pause(500);
      }
      if (on) done.current();
    })();
    return () => {
      on = false;
    };
  }, [start, intro]);
  return <ChessgroundBoard fen={toFen(view.p, view.turn)} orientation="w" turnColor={view.turn} movableColor={null} dests={NO_DESTS} lastMove={view.last} check={inCheck(view.p)} shapes={view.shapes} />;
}
