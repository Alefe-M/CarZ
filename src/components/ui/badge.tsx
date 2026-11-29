import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Rótulos de status com cor semântica. Os nomes das variantes de status
 * (preparacao, a_venda, vendido) seguem o mapeamento da seção 3.2 da proposta.
 */
export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "default"
    | "secondary"
    | "outline"
    | "preparacao"
    | "a_venda"
    | "vendido"
    | "parts"
    | "labor"
    | "fipe";
}

const variantStyles: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "border-transparent bg-surface-raised text-text",
  secondary: "border-transparent bg-surface-raised text-text-muted",
  outline: "border-border text-text-muted bg-transparent",
  preparacao: "border-info/30 bg-info/10 text-info",
  a_venda: "border-brand/30 bg-brand/10 text-brand",
  vendido: "border-success/30 bg-success/10 text-success",
  parts: "border-border bg-surface-raised text-text-muted",
  labor: "border-border bg-surface-raised text-text-muted",
  fipe: "border-brand/30 bg-brand/10 text-brand",
};

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-sm font-medium",
        variantStyles[variant],
        className
      )}
      {...props}
    />
  );
}
