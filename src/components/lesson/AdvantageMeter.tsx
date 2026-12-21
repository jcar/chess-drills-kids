// A tug-of-war bar from the engine eval: no numbers, just who's winning.

export function AdvantageMeter({ cp, playerColor }: { cp: number; playerColor: "w" | "b" }) {
  // Win-probability curve: ±250 cp is about 73% / 27%.
  const share = 1 / (1 + Math.exp(-cp / 250));
  const mine = playerColor === "w" ? "bg-slate-100" : "bg-slate-900";
  const theirs = playerColor === "w" ? "bg-slate-900" : "bg-slate-100";
  return (
    <div className="flex h-5 w-full overflow-hidden rounded-full ring-2 ring-white/20" aria-label="advantage meter" data-share={share.toFixed(2)}>
      <div className={`${mine} transition-[width] duration-700 ease-out`} style={{ width: `${share * 100}%` }} />
      <div className={`${theirs} flex-1`} />
    </div>
  );
}
