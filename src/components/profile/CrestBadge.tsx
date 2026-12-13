// A round crest badge: the picture a pre-reader recognises as "me".

import { crestLook } from "./crests.ts";

/** A round crest badge. `size` is the badge's width in px. */
export function CrestBadge({ crest, size = 64, className = "" }: { crest: string; size?: number; className?: string }) {
  const look = crestLook(crest);
  const Icon = look.icon;
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-white shadow-lg ${look.bg} ${className}`} style={{ width: size, height: size }} aria-hidden>
      <Icon size={Math.round(size * 0.58)} strokeWidth={2.25} />
    </span>
  );
}
