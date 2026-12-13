// Engine budgets. Tune on the real iPad: a coach grade should come back in
// about a second. `movetime` caps the search even if `depth` isn't reached.

export const COACH = { depth: 10, movetime: 1500, multiPV: 6 } as const;
