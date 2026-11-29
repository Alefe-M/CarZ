import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Variantes de ação. Uma cor de ação principal (brand) e neutros.
 * `emerald` é aceito por compatibilidade e renderiza como `default`.
 */
export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive" | "emerald";
  size?: "default" | "sm" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50";

    const variantStyles: Record<NonNullable<ButtonProps["variant"]>, string> = {
      default: "bg-brand text-white hover:opacity-90",
      emerald: "bg-brand text-white hover:opacity-90",
      secondary: "bg-surface-raised text-text hover:opacity-80",
      outline: "border border-border bg-transparent text-text hover:bg-surface",
      ghost: "text-text-muted hover:bg-surface hover:text-text",
      destructive: "bg-danger text-canvas hover:opacity-90",
    };

    const sizeStyles = {
      default: "h-10 px-4",
      sm: "h-9 px-3 text-sm",
      lg: "h-11 px-6 text-base",
      icon: "h-10 w-10 p-0",
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
