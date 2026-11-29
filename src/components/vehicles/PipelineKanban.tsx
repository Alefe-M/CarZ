"use client";

import React from "react";
import { useGarage } from "@/context/GarageContext";
import { VehicleCard } from "@/components/vehicles/VehicleCard";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency, cn } from "@/lib/utils";
import { Wrench, Tag, CheckCircle2 } from "lucide-react";

interface PipelineKanbanProps {
  onOpenExpenseModal: (vehicleId: string) => void;
  onOpenSaleModal: (vehicleId: string) => void;
}

/** Cor de status do mapeamento fixo (docs/design-system-proposta.md, seção 3.2). */
const STATUS_DOT = {
  preparacao: "bg-info",
  aVenda: "bg-brand",
  vendido: "bg-success",
} as const;

function ColumnHeader({
  etapa,
  titulo,
  quantidade,
  total,
  dot,
  icone,
}: {
  etapa: string;
  titulo: string;
  quantidade: number;
  total: number;
  dot: string;
  icone: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border px-4 py-3">
      <span className="mt-0.5 text-text-muted">{icone}</span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium text-text">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
          <span className="truncate">{titulo}</span>
          <span className="font-normal tabular-nums text-text-muted">{quantidade}</span>
        </p>
        <p className="mt-0.5 text-xs text-text-muted">
          {etapa} · <span className="tabular-nums">{formatCurrency(total)}</span>
        </p>
      </div>
    </div>
  );
}

export function PipelineKanban({ onOpenExpenseModal, onOpenSaleModal }: PipelineKanbanProps) {
  const { vehicles, updateVehicleStatus } = useGarage();

  const prepVehicles = vehicles.filter((v) => v.status === "PREPARACAO");
  const forSaleVehicles = vehicles.filter((v) => v.status === "A_VENDA");
  const soldVehicles = vehicles.filter((v) => v.status === "VENDIDO");

  const prepTotal = prepVehicles.reduce((acc, v) => acc + v.totalAccumulatedCost, 0);
  const forSaleTotal = forSaleVehicles.reduce(
    (acc, v) => acc + (v.targetSalePrice || v.totalAccumulatedCost),
    0
  );
  const soldTotal = soldVehicles.reduce((acc, v) => acc + v.totalAccumulatedCost, 0);

  const handleAdvanceToForSale = (vehicleId: string) => {
    updateVehicleStatus(vehicleId, "A_VENDA", "Veículo revisado e liberado para venda.");
  };

  const colunaClasse = "flex flex-col rounded-lg border border-border bg-surface";
  const listaClasse = "flex-1 space-y-3 overflow-y-auto p-3 max-h-[calc(100vh-280px)]";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <section className={colunaClasse} aria-label="Preparação">
        <ColumnHeader
          etapa="Etapa 1"
          titulo="Preparação"
          quantidade={prepVehicles.length}
          total={prepTotal}
          dot={STATUS_DOT.preparacao}
          icone={<Wrench className="h-4 w-4" />}
        />
        <div className={listaClasse}>
          {prepVehicles.length === 0 ? (
            <EmptyState title="Nenhum veículo em preparação" description="Cadastre uma entrada para começar." />
          ) : (
            prepVehicles.map((vehicle) => (
              <VehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                onOpenExpenseModal={onOpenExpenseModal}
                onAdvanceStatus={handleAdvanceToForSale}
              />
            ))
          )}
        </div>
      </section>

      <section className={colunaClasse} aria-label="À venda">
        <ColumnHeader
          etapa="Etapa 2"
          titulo="À venda"
          quantidade={forSaleVehicles.length}
          total={forSaleTotal}
          dot={STATUS_DOT.aVenda}
          icone={<Tag className="h-4 w-4" />}
        />
        <div className={listaClasse}>
          {forSaleVehicles.length === 0 ? (
            <EmptyState title="Nenhum veículo anunciado" description="Libere um veículo da preparação para vender." />
          ) : (
            forSaleVehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} onOpenSaleModal={onOpenSaleModal} />
            ))
          )}
        </div>
      </section>

      <section className={colunaClasse} aria-label="Vendidos">
        <ColumnHeader
          etapa="Etapa 3"
          titulo="Vendidos"
          quantidade={soldVehicles.length}
          total={soldTotal}
          dot={STATUS_DOT.vendido}
          icone={<CheckCircle2 className="h-4 w-4" />}
        />
        <div className={listaClasse}>
          {soldVehicles.length === 0 ? (
            <EmptyState title="Nenhuma venda registrada" description="As vendas concluídas aparecem aqui." />
          ) : (
            soldVehicles.map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} />)
          )}
        </div>
      </section>
    </div>
  );
}
