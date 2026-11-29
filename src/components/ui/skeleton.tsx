import * as React from "react";
import { cn } from "@/lib/utils";

/** Placeholder de carregamento com a forma do conteúdo final. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-surface-raised", className)} {...props} />;
}
