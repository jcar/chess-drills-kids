// The coach's words as text, for levels with captions (Advanced). The same line
// the voice says, so it works with the sound off. Nothing renders at the other
// levels: young players get the voice and the board arrows only.

import { useEffect } from "react";
import { clearCaption, useCaption } from "../audio/VoiceCoach.ts";
import { useLevelConfig } from "../store/useProfileStore.ts";

export function CoachCaption({ className = "" }: { className?: string }) {
  const on = useLevelConfig().captions;
  const line = useCaption();
  // Leaving the screen: the next one starts with no stale line.
  useEffect(() => clearCaption, []);
  if (!on) return null;
  return (
    // A fixed minimum height, so the board doesn't resize as lines come and go.
    <p className={`min-h-[4.75rem] landscape:min-h-[5.25rem] rounded-2xl bg-panel/80 px-4 py-3 text-lg leading-snug font-bold text-slate-100 ${className}`} data-testid="caption" data-voice-id={line?.voiceId ?? ""}>
      {line?.voiceText ?? ""}
    </p>
  );
}
