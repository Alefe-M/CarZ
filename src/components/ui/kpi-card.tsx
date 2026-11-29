import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Indicador numérico. Um único padrão para todos os KPIs: rótulo, valor e
 * detalhe. A cor aparece só no ícone, nunca no fundo do cartão.
 */
export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "neutral" | "brand" | "success" | "warning" | "info";
  className?: string;
}

const toneIcon: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  neutral: "text-text-muted",
  brand: "text-brand",
  success: "text-success",
  warning: "text-warning",
  info: "text-info",
};

export function KpiCard({ label, value, hint, icon, tone = "neutral", className }: KpiCardProps) {
  return (
    <div className={cn("min-w-0 rounded-lg border border-border bg-surface p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-text-muted">{label}</p>
        {icon && <span className={cn("shrink-0", toneIcon[tone])}>{icon}</span>}
      </div>
      <p className="mt-2 whitespace-nowrap text-2xl font-semibold tabular-nums text-text">{value}</p>
      {hint && <p className="mt-1 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}
