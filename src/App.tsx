import { useEffect, useState } from "react";
import { findNode } from "./plugins/registry.ts";
import { primeAudioOnFirstTap } from "./audio/VoiceCoach.ts";
import { LessonRunner } from "./components/lesson/LessonRunner.tsx";
import { WorldSelector } from "./components/map/WorldSelector.tsx";

type View = { name: "map" } | { name: "lesson"; nodeId: string };

export default function App() {
  const [view, setView] = useState<View>({ name: "map" });
  useEffect(() => primeAudioOnFirstTap(), []);

  if (view.name === "lesson") {
    const found = findNode(view.nodeId);
    if (found) return <LessonRunner key={view.nodeId} plugin={found.plugin} node={found.node} onExit={() => setView({ name: "map" })} />;
  }
  return <WorldSelector onOpen={(nodeId) => setView({ name: "lesson", nodeId })} />;
}
