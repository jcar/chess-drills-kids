// Where a board inside a WarmupShell puts its clue button (the shell's top row).
import { createContext } from "react";

export const ClueSlot = createContext<HTMLElement | null>(null);
