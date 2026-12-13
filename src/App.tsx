import { useEffect, useState } from "react";
import { findNode } from "./plugins/registry.ts";
import { primeAudioOnFirstTap } from "./audio/VoiceCoach.ts";
import { LessonRunner } from "./components/lesson/LessonRunner.tsx";
import { WorldSelector } from "./components/map/WorldSelector.tsx";
import { ParentArea } from "./components/parent/ParentArea.tsx";
import { ParentGate } from "./components/parent/ParentGate.tsx";
import { goParentRoute, useParentRoute } from "./components/parent/route.ts";
import { RecipeCards } from "./components/print/RecipeCards.tsx";

type View = { name: "map" } | { name: "lesson"; nodeId: string };

export default function App() {
  const [view, setView] = useState<View>({ name: "map" });
  useEffect(() => primeAudioOnFirstTap(), []);
  // Grown-up screens (#parent, #print). The gate is passed once per visit.
  const parentRoute = useParentRoute();
  const [gatePassed, setGatePassed] = useState(false);
  // Left by any route (e.g. browser back): ask again next time.
  if (!parentRoute && gatePassed) setGatePassed(false);
  const leaveParent = () => goParentRoute(null);
  if (parentRoute && !gatePassed) return <ParentGate onPass={() => setGatePassed(true)} onCancel={leaveParent} />;
  if (parentRoute === "print") return <RecipeCards onExit={() => goParentRoute("parent")} />;
  if (parentRoute === "parent") {
    // TODO: connect the TournamentWarmup view: pass onTournamentWarmup={() => { leaveParent(); setView(<warm-up view>); }}
    // (ParentArea switches the active profile to the chosen kid before calling it).
    return <ParentArea onExit={leaveParent} onPrint={() => goParentRoute("print")} />;
  }

  if (view.name === "lesson") {
    const found = findNode(view.nodeId);
    if (found) return <LessonRunner key={view.nodeId} plugin={found.plugin} node={found.node} onExit={() => setView({ name: "map" })} />;
  }
  return <WorldSelector onOpen={(nodeId) => setView({ name: "lesson", nodeId })} />;
}
