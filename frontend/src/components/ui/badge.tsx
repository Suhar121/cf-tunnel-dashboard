import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "outline" | "gold" | "crimson" | "emerald" | "amber" | "cobalt";
}

// Quiet tags: a dot of colour carries the meaning, the text stays readable.
const variants = {
  default: "bg-raised text-fg-2 border-line",
  secondary: "bg-sunken text-fg-2 border-line",
  outline: "bg-transparent text-fg-2 border-line",
  cobalt: "bg-accent/10 text-accent-ink border-accent/20",
  gold: "bg-accent/10 text-accent-ink border-accent/20",
  crimson: "bg-err/10 text-err border-err/20",
  emerald: "bg-ok/10 text-ok border-ok/20",
  amber: "bg-warn/10 text-warn border-warn/20",
};

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 h-5 px-1.5 text-xs font-medium rounded-md border whitespace-nowrap",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
