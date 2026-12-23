import { useEffect, useState } from "react";
import { primeAudioOnFirstTap } from "./audio/VoiceCoach.ts";
import { AnyLesson } from "./components/AnyLesson.tsx";
import { FinishScreen } from "./components/mates/FinishScreen.tsx";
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

type Page = "map" | "finish" | "tactics";
type View = { name: Page } | { name: "lesson"; nodeId: string };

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
    // Back to the page the lesson was picked from.
    const from: Page = findMateLesson(view.nodeId) ? "finish" : findTacticLesson(view.nodeId) ? "tactics" : "map";
    return <AnyLesson id={view.nodeId} onExit={() => setView({ name: from })} />;
  }
  const open = (nodeId: string) => setView({ name: "lesson", nodeId });
  if (view.name === "tactics") return <TacticsScreen onOpen={open} onExit={() => setView({ name: "map" })} />;
  if (view.name === "finish") return <FinishScreen onOpen={open} onExit={() => setView({ name: "map" })} />;
  return <WorldSelector onOpen={open} onExtra={(name) => setView({ name })} />;
}
