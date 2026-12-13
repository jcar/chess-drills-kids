import { useEffect, useState } from "react";
import { findNode } from "./plugins/registry.ts";
import { primeAudioOnFirstTap } from "./audio/VoiceCoach.ts";
import { LessonRunner } from "./components/lesson/LessonRunner.tsx";
import { WorldSelector } from "./components/map/WorldSelector.tsx";
import { DailySession } from "./components/session/DailySession.tsx";
import { TournamentWarmup } from "./components/session/TournamentWarmup.tsx";
import { closeSession, useSessionNav } from "./components/session/nav.ts";

type View = { name: "map" } | { name: "lesson"; nodeId: string };

export default function App() {
  const [view, setView] = useState<View>({ name: "map" });
  useEffect(() => primeAudioOnFirstTap(), []);
  // "Play today" and the parent area's Tournament Warm-up (components/session/nav.ts).
  const session = useSessionNav();
  if (session?.view === "today") return <DailySession key={session.startedAt} warmup={session.warmup} startXp={session.startXp} onExit={closeSession} />;
  if (session?.view === "tournament") return <TournamentWarmup key={session.startedAt} onExit={closeSession} />;

  if (view.name === "lesson") {
    const found = findNode(view.nodeId);
    if (found) return <LessonRunner key={view.nodeId} plugin={found.plugin} node={found.node} onExit={() => setView({ name: "map" })} />;
  }
  return <WorldSelector onOpen={(nodeId) => setView({ name: "lesson", nodeId })} />;
}
