import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "outline" | "ghost" | "gold" | "destructive";
  size?: "xs" | "sm" | "default" | "lg" | "icon";
  isLoading?: boolean;
}

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium select-none cursor-pointer " +
  "transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas " +
  "disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0";

const variants = {
  // Primary: the one accent fill on a screen
  default: "bg-accent text-accent-fg hover:bg-accent-hover shadow-highlight",
  // Secondary: raised surface with a hairline
  secondary: "bg-raised text-fg border border-line hover:border-line-strong shadow-highlight",
  outline: "bg-transparent text-fg border border-line hover:bg-raised hover:border-line-strong",
  ghost: "bg-transparent text-fg-2 hover:bg-raised hover:text-fg",
  gold: "bg-accent/10 text-accent-ink border border-accent/25 hover:bg-accent/15",
  destructive: "bg-err/10 text-err border border-err/25 hover:bg-err/15",
};

const sizes = {
  xs: "h-7 px-2.5 text-xs gap-1.5 rounded-md [&_svg]:size-3.5",
  sm: "h-8 px-3 text-[13px]",
  default: "h-9 px-4 text-sm",
  lg: "h-10 px-5 text-sm",
  icon: "h-8 w-8",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", isLoading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || isLoading}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {isLoading && <Loader2 className="animate-spin" />}
      {children}
    </button>
  )
);

Button.displayName = "Button";
