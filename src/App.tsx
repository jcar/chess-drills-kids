import { useEffect, useState } from "react";
import { findNode } from "./plugins/registry.ts";
import { primeAudioOnFirstTap } from "./audio/VoiceCoach.ts";
import { LessonRunner } from "./components/lesson/LessonRunner.tsx";
import { FinishScreen } from "./components/mates/FinishScreen.tsx";
import { MateLesson } from "./components/mates/MateLesson.tsx";
import { TacticsLesson } from "./components/tactics/TacticsLesson.tsx";
import { TacticsScreen } from "./components/tactics/TacticsScreen.tsx";
import { findMateLesson } from "./mates/lessons.ts";
import { findTacticLesson } from "./tactics/puzzles.ts";
import { WorldSelector } from "./components/map/WorldSelector.tsx";
import { ParentArea } from "./components/parent/ParentArea.tsx";
import { ParentGate } from "./components/parent/ParentGate.tsx";
import { goParentRoute, useParentRoute } from "./components/parent/route.ts";
import { RecipeCards } from "./components/print/RecipeCards.tsx";
import { DailySession } from "./components/session/DailySession.tsx";
import { TournamentWarmup } from "./components/session/TournamentWarmup.tsx";
import { closeSession, openTournamentWarmup, useSessionNav } from "./components/session/nav.ts";

type View = { name: "map" } | { name: "finish" | "tactics" } | { name: "lesson"; nodeId: string };

export default function App() {
  const [view, setView] = useState<View>({ name: "map" });
  useEffect(() => primeAudioOnFirstTap(), []);
  // Settings screens (#parent, #print). The gate is passed once per visit.
  const parentRoute = useParentRoute();
  // "Play today" and the parent area's Tournament Warm-up (components/session/nav.ts).
  const session = useSessionNav();
  const [gatePassed, setGatePassed] = useState(false);
  // Left by any route (e.g. browser back): ask again next time.
  if (!parentRoute && gatePassed) setGatePassed(false);
  const leaveParent = () => goParentRoute(null);
  if (parentRoute && !gatePassed) return <ParentGate onPass={() => setGatePassed(true)} onCancel={leaveParent} />;
  if (parentRoute === "print") return <RecipeCards onExit={() => goParentRoute("parent")} />;
  if (parentRoute === "parent") {
    // ParentArea switches the active profile to the chosen player before starting the warm-up.
    return (
      <ParentArea
        onExit={leaveParent}
        onPrint={() => goParentRoute("print")}
        onTournamentWarmup={() => {
          leaveParent();
          openTournamentWarmup();
        }}
      />
    );
  }
  if (session?.view === "today") return <DailySession key={session.startedAt} warmup={session.warmup} startXp={session.startXp} onExit={closeSession} />;
  if (session?.view === "tournament") return <TournamentWarmup key={session.startedAt} onExit={closeSession} />;

  if (view.name === "lesson") {
    const mate = findMateLesson(view.nodeId);
    if (mate) return <MateLesson key={view.nodeId} lesson={mate} onExit={() => setView({ name: "finish" })} />;
    const tactic = findTacticLesson(view.nodeId);
    if (tactic) return <TacticsLesson key={view.nodeId} lesson={tactic} onExit={() => setView({ name: "tactics" })} />;
    const found = findNode(view.nodeId);
    if (found) return <LessonRunner key={view.nodeId} plugin={found.plugin} node={found.node} onExit={() => setView({ name: "map" })} />;
  }
  const open = (nodeId: string) => setView({ name: "lesson", nodeId });
  if (view.name === "tactics") return <TacticsScreen onOpen={open} onExit={() => setView({ name: "map" })} />;
  if (view.name === "finish") return <FinishScreen onOpen={open} onExit={() => setView({ name: "map" })} />;
  return <WorldSelector onOpen={open} onExtra={(name) => setView({ name })} />;
}
