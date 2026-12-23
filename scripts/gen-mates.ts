// Works out the method's move for every king-and-queen and king-and-rook position
// (src/mates/table.ts). Run `npm run mates:build` after changing options() in
// src/mates/method.ts; the unit tests check that every position still ends in mate.
//
// Filled from mate outwards: a position gets its move once every reply to that move
// already has one. The method's favourite move is waited for a few rounds; if it is still
// not ready (it would go round in circles), the next best that is ready is taken.

import { writeFileSync } from "node:fs";
import { dist, guarded, play, replies, type Heavy, type Pos } from "../src/mates/board.ts";
import { options } from "../src/mates/method.ts";
import { CORNER, indexOf, SIZE, turn } from "../src/mates/table.ts";

const PATIENCE = 3;

function build(t: Heavy): Uint8Array {
  const table = new Uint8Array(SIZE);
  type Row = { id: number; waited: number; opts: { code: number; next: number[] }[] };
  let todo: Row[] = [];
  for (const bk of CORNER)
    for (let k = 0; k < 64; k++)
      for (let sq = 0; sq < 64; sq++) {
        const p: Pos = { k, bk, men: [{ t, sq }] };
        if (k === sq || sq === bk || dist(k, bk) < 2 || guarded(p)[bk]) continue;
        // Only the way up that turn() picks is ever looked up.
        const me = turn(p);
        if (me.k !== k || me.sq !== sq) continue;
        todo.push({
          id: indexOf(me),
          waited: 0,
          opts: options(p).map(({ m, mate }) => {
            const n = play(p, m);
            return { code: 1 + m.to + (m.from === k ? 64 : 0), next: mate ? [] : replies(n).map((r) => indexOf(turn({ ...n, bk: r }))) };
          }),
        });
      }
  const total = todo.length;
  for (let round = 1; todo.length; round++) {
    const rest: Row[] = [];
    const ready: [number, number][] = [];
    let waiting = false;
    for (const row of todo) {
      const i = row.opts.findIndex((o) => o.next.every((x) => table[x]));
      if (i > 0 && row.waited < PATIENCE) {
        row.waited++;
        waiting = true;
        rest.push(row);
      } else if (i < 0) rest.push(row);
      else ready.push([row.id, row.opts[i].code]);
    }
    for (const [id, code] of ready) table[id] = code;
    if (!ready.length && !waiting) throw new Error(`${t}: ${rest.length} positions never mate`);
    todo = rest;
    if (!todo.length) console.log(`${t}: ${total} positions in ${round} rounds`);
  }
  return table;
}

const b64 = (a: Uint8Array) => Buffer.from(a).toString("base64");
writeFileSync(new URL("../src/generated/mateTables.json", import.meta.url), JSON.stringify({ q: b64(build("q")), r: b64(build("r")) }) + "\n");
