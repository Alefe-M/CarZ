"use client";

import React, { useEffect, useState } from "react";
import { useGarage } from "@/context/GarageContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { BarChart3, ArrowUpRight, Layers } from "lucide-react";

interface DreTotals {
  totalRevenue: number;
  totalCMV: number;
  totalGrossProfit: number;
  totalCommissions: number;
  totalTaxes: number;
  totalOtherDeductions: number;
  totalGeneralExpenses: number;
  operatingResult: number;
}

interface MetricsResponse {
  dre: DreTotals;
}

const ERROR_MESSAGE = "Não foi possível carregar o demonstrativo. Tente novamente.";

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(month: string): string {
  const [year, monthNumber] = month.split("-");
  return `${monthNumber}/${year}`;
}

export default function ReportsPage() {
  const { garage, vehicles } = useGarage();

  const [month, setMonth] = useState<string>(currentMonthValue);
  const [dre, setDre] = useState<DreTotals | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // DRE: única fonte é o endpoint de métricas do servidor (filtra pelo mês e desconta deduções)
  useEffect(() => {
    if (!garage.id || !month) return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(
      `/api/v1/garages/${garage.id}/dashboard/metrics?month=${encodeURIComponent(month)}`,
      { signal: controller.signal }
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("request failed");
        return (await response.json()) as MetricsResponse;
      })
      .then((data) => {
        setDre(data.dre);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setDre(null);
        setError(ERROR_MESSAGE);
        setLoading(false);
      });

    return () => controller.abort();
  }, [garage.id, month]);

  // Margens calculadas a partir dos totais do servidor
  const totalRevenue = dre?.totalRevenue ?? 0;
  const grossMargin = dre && totalRevenue > 0 ? (dre.totalGrossProfit / totalRevenue) * 100 : 0;
  const operatingMargin = dre && totalRevenue > 0 ? (dre.operatingResult / totalRevenue) * 100 : 0;
  const operatingResult = dre?.operatingResult ?? 0;

  // Capital imobilizado em pátio (não é DRE): veículos não vendidos
  const activeVehicles = vehicles.filter((v) => v.status !== "VENDIDO");
  const totalPartsInYard = activeVehicles.reduce((acc, v) => acc + v.totalPartsCost, 0);
  const totalLaborInYard = activeVehicles.reduce((acc, v) => acc + v.totalLaborCost, 0);

  const ready = dre !== null && !loading && !error;
  const dreValue = (value: number | undefined) => (ready ? formatCurrency(value ?? 0) : "—");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Relatórios & Demonstrativo de Resultado (DRE)
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Apuração contábil e gerencial do resultado da garagem: margens, CMV e lucro operacional.
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="dre-month" className="text-[11px] font-medium text-zinc-400">
            Mês de competência
          </label>
          <input
            id="dre-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/20 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Top Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-zinc-400">
              Receita Bruta de {formatMonthLabel(month)}
            </span>
            <CardTitle className="text-2xl font-bold text-zinc-100">
              {dreValue(dre?.totalRevenue)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-emerald-500/30 bg-emerald-950/10">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-emerald-400">Lucro Bruto</span>
            <CardTitle className="text-2xl font-bold text-emerald-400">
              {dreValue(dre?.totalGrossProfit)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-xs text-emerald-300 flex items-center font-medium">
              <ArrowUpRight className="h-3.5 w-3.5 mr-0.5" />
              Margem bruta de {ready ? formatPercent(grossMargin) : "—"}
            </span>
          </CardContent>
        </Card>

        <Card className="border-blue-500/30 bg-blue-950/10">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-blue-400">Resultado Operacional</span>
            <CardTitle className="text-2xl font-bold text-blue-400">
              {dreValue(dre?.operatingResult)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-xs text-blue-300 font-medium">
              Margem operacional de {ready ? formatPercent(operatingMargin) : "—"}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Demonstrativo DRE Detalhado */}
      <Card className="border-zinc-800 bg-zinc-900/60">
        <CardHeader>
          <CardTitle className="text-base font-bold text-zinc-100 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-400" />
            <span>Estrutura do DRE Mensal (Competência)</span>
          </CardTitle>
          <CardDescription>
            Valores do período selecionado, calculados pelo servidor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && !dre ? (
            <p className="text-xs text-zinc-400 py-6 text-center">Carregando demonstrativo...</p>
          ) : (
            <div className="space-y-3 text-xs">
              {/* 1. Receita */}
              <div className="flex justify-between items-center py-2 border-b border-zinc-800 text-sm">
                <span className="font-semibold text-zinc-200">1. (+) RECEITA OPERACIONAL BRUTA</span>
                <span className="font-bold text-zinc-100">{dreValue(dre?.totalRevenue)}</span>
              </div>

              {/* 2. CMV */}
              <div className="space-y-1.5 pl-3 border-l-2 border-rose-500/40">
                <div className="flex justify-between text-zinc-400">
                  <span>2. (-) CUSTO DOS VEÍCULOS VENDIDOS (CMV)</span>
                  <span className="font-semibold text-rose-400">
                    {ready ? `-${formatCurrency(dre.totalCMV)}` : "—"}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Inclui valores de aquisição original somados a todas as peças trocadas e mão de obra alocada.
                </p>
              </div>

              {/* 3. Lucro Bruto */}
              <div className="flex justify-between items-center py-2.5 bg-emerald-500/10 px-3 rounded-lg border border-emerald-500/30 text-sm">
                <span className="font-bold text-emerald-300">3. (=) LUCRO BRUTO OPERACIONAL</span>
                <span className="font-extrabold text-emerald-400">
                  {ready
                    ? `${formatCurrency(dre.totalGrossProfit)} (${formatPercent(grossMargin)})`
                    : "—"}
                </span>
              </div>

              {/* 4. Deduções sobre vendas */}
              <div className="space-y-1.5 pl-3 border-l-2 border-amber-500/40 pt-2">
                <div className="flex justify-between text-zinc-400">
                  <span>4. (-) COMISSÕES SOBRE VENDAS</span>
                  <span className="font-semibold text-amber-400">
                    {ready ? `-${formatCurrency(dre.totalCommissions)}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>5. (-) IMPOSTOS SOBRE VENDAS</span>
                  <span className="font-semibold text-amber-400">
                    {ready ? `-${formatCurrency(dre.totalTaxes)}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>6. (-) OUTRAS DEDUÇÕES</span>
                  <span className="font-semibold text-amber-400">
                    {ready ? `-${formatCurrency(dre.totalOtherDeductions)}` : "—"}
                  </span>
                </div>
              </div>

              {/* 7. Despesas Gerais */}
              <div className="space-y-1.5 pl-3 border-l-2 border-amber-500/40 pt-2">
                <div className="flex justify-between text-zinc-400">
                  <span>7. (-) DESPESAS OPERACIONAIS FIXAS DA GARAGEM</span>
                  <span className="font-semibold text-amber-400">
                    {ready ? `-${formatCurrency(dre.totalGeneralExpenses)}` : "—"}
                  </span>
                </div>
              </div>

              {/* 8. Resultado Operacional */}
              <div className="flex justify-between items-center py-3 bg-zinc-950 px-4 rounded-xl border border-zinc-800 text-base font-extrabold mt-4">
                <span className="text-zinc-100">8. (=) RESULTADO OPERACIONAL DO PERÍODO</span>
                <span className={operatingResult >= 0 ? "text-emerald-400" : "text-rose-400"}>
                  {ready ? formatCurrency(operatingResult) : "—"}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Patrimônio Imobilizado em Pátio */}
      <Card className="border-zinc-800 bg-zinc-900/60">
        <CardHeader>
          <CardTitle className="text-sm font-bold text-zinc-200 flex items-center gap-2">
            <Layers className="h-4 w-4 text-zinc-400" />
            <span>Investimento Total Imobilizado em Estoque Ativo</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <span className="text-zinc-400 text-[11px] block">Capital em Veículos (Compra)</span>
              <span className="text-sm font-bold text-zinc-200">
                {formatCurrency(activeVehicles.reduce((acc, v) => acc + v.acquisitionPrice, 0))}
              </span>
            </div>
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <span className="text-cyan-400 text-[11px] block">Peças Aplicadas no Pátio</span>
              <span className="text-sm font-bold text-cyan-400">
                {formatCurrency(totalPartsInYard)}
              </span>
            </div>
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <span className="text-violet-400 text-[11px] block">Mão de Obra / Serviços no Pátio</span>
              <span className="text-sm font-bold text-violet-400">
                {formatCurrency(totalLaborInYard)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
