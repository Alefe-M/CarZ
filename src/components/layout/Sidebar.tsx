"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGarage } from "@/context/GarageContext";
import { GarageSwitcher } from "@/components/tenant/GarageSwitcher";
import {
  LayoutDashboard,
  Car,
  Receipt,
  BadgeDollarSign,
  BarChart3,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Rótulos de papel exibidos ao usuário, a partir do valor do banco (GarageRole). */
const ROTULO_PAPEL: Record<string, string> = {
  OWNER: "Proprietário",
  ADMIN: "Administrador",
  GERENTE: "Gerente",
  VENDEDOR: "Vendedor",
  MECANICO: "Mecânico",
  VIEWER: "Visualizador",
};

/** Iniciais de até duas palavras do nome (ex.: "Maria Souza" -> "MS"). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (primeira + ultima).toUpperCase();
}

export function Sidebar({
  className,
  usuario,
}: {
  className?: string;
  usuario: { name: string; email: string };
}) {
  const pathname = usePathname();
  const { garage, vehicles } = useGarage();

  const prepCount = vehicles.filter((v) => v.status === "PREPARACAO").length;
  const forSaleCount = vehicles.filter((v) => v.status === "A_VENDA").length;
  const soldCount = vehicles.filter((v) => v.status === "VENDIDO").length;

  const basePath = `/${garage.slug}`;

  const navItems = [
    {
      label: "Dashboard",
      href: basePath,
      icon: LayoutDashboard,
      active: pathname === basePath,
    },
    {
      label: "Estoque de Veículos",
      href: `${basePath}/veiculos`,
      icon: Car,
      active: pathname.startsWith(`${basePath}/veiculos`),
      stages: [
        { label: "Prep", count: prepCount, color: "text-warning bg-warning/10 border-warning/20" },
        { label: "Venda", count: forSaleCount, color: "text-success bg-success/10 border-success/20" },
        { label: "Vend", count: soldCount, color: "text-info bg-info/10 border-info/20" },
      ],
    },
    {
      label: "Despesas Gerais",
      href: `${basePath}/despesas`,
      icon: Receipt,
      active: pathname.startsWith(`${basePath}/despesas`),
    },
    {
      label: "Vendas & Trade-in",
      href: `${basePath}/vendas`,
      icon: BadgeDollarSign,
      active: pathname.startsWith(`${basePath}/vendas`),
    },
    {
      label: "Relatórios DRE",
      href: `${basePath}/relatorios`,
      icon: BarChart3,
      active: pathname.startsWith(`${basePath}/relatorios`),
    },
  ];

  // Administração da garagem: só para OWNER e ADMIN (a proteção real está nas rotas).
  if (garage.role === "OWNER" || garage.role === "ADMIN") {
    navItems.push({
      label: "Administração",
      href: `${basePath}/administracao`,
      icon: Settings,
      active: pathname.startsWith(`${basePath}/administracao`),
    });
  }

  return (
    <aside
      className={cn(
        "hidden md:flex flex-col w-64 border-r border-border/80 bg-canvas/90 h-screen sticky top-0 z-40 select-none",
        className
      )}
    >
      {/* Brand Header */}
      <div className="p-4 pb-2 border-b border-border/60">
        <div className="flex items-center justify-between mb-3 px-1">
          <Link href={basePath} className="flex items-center space-x-2 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white group-hover:opacity-90 transition-opacity">
              <Car className="h-5 w-5" />
            </div>
            <div className="flex items-center">
              <span className="text-xl font-bold tracking-tight text-text">
                Car<span className="text-brand">Z</span>
              </span>
              <span className="ml-1.5 rounded-full bg-brand/10 px-1.5 py-0.5 text-[9px] font-bold text-brand border border-brand/20">
                PRO
              </span>
            </div>
          </Link>
        </div>

        {/* Tenant Switcher */}
        <GarageSwitcher />
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        <div className="px-3 pb-1 text-xs font-semibold text-text-muted">
          Menu Principal
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col rounded-xl px-3 py-2 text-sm font-medium transition-all group",
                item.active
                  ? "bg-surface-raised/90 text-text shadow-sm border border-border/60"
                  : "text-text-muted hover:bg-surface hover:text-text border border-transparent"
              )}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 transition-colors",
                      item.active ? "text-brand" : "text-text-muted group-hover:text-text"
                    )}
                  />
                  <span>{item.label}</span>
                </div>
              </div>

              {/* Stage Sub-indicators if present */}
              {item.stages && (
                <div className="flex items-center space-x-1 mt-2 pt-1 border-t border-border/40">
                  {item.stages.map((stg) => (
                    <span
                      key={stg.label}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-xs font-semibold border",
                        stg.color
                      )}
                    >
                      {stg.count} {stg.label}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          );
        })}
      </div>

      {/* Bottom User Card */}
      <div className="p-3 border-t border-border/80 bg-canvas/60">
        <div className="flex items-center justify-between rounded-xl bg-surface/60 p-2.5 border border-border/60">
          <div className="flex items-center space-x-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success border border-success/20 font-semibold text-sm">
              {iniciais(usuario.name)}
            </div>
            <div className="truncate">
              <div className="text-sm font-semibold text-text truncate" title={usuario.email}>
                {usuario.name}
              </div>
              <div className="text-xs text-text-muted flex items-center space-x-1">
                <ShieldCheck className="h-3 w-3 text-success" />
                <span>{ROTULO_PAPEL[garage.role] ?? garage.role}</span>
              </div>
            </div>
          </div>
          <button className="rounded-lg p-1.5 text-text-muted hover:bg-surface-raised hover:text-text transition-colors">
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
