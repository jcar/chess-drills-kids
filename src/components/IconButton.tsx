// A square tap target with its name under the picture. Every icon button on a board
// screen uses it: the picture is enough for a player who can't read yet, and the word is
// there for everyone else.

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface IconButtonProps {
  icon: LucideIcon;
  /** The word under the picture. */
  label: string;
  /** For screen readers (and tests), when the word alone doesn't say enough. */
  name?: string;
  onClick: () => void;
  disabled?: boolean;
  /** Colours: background and text. */
  look?: string;
  className?: string;
  iconClass?: string;
  testId?: string;
  attrs?: Record<`data-${string}`, string>;
  children?: ReactNode;
}

export function IconButton({ icon: Icon, label, name, onClick, disabled, look = "bg-slate-700", className = "", iconClass = "", testId, attrs, children }: IconButtonProps) {
  return (
    <button className={`btn relative flex h-[60px] min-w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 ${look} ${className}`} onClick={onClick} disabled={disabled} aria-label={name ?? label} data-testid={testId} {...attrs}>
      <Icon size={26} className={iconClass} />
      <span className="text-[12px] leading-none font-extrabold">{label}</span>
      {children}
    </button>
  );
}
