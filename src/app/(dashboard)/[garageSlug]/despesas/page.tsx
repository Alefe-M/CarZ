"use client";

import React, { useState } from "react";
import { useGarage } from "@/context/GarageContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Receipt, Plus, CheckCircle2, Clock, DollarSign, Building2 } from "lucide-react";

export default function GeneralExpensesPage() {
  const { garage, generalExpenses, addGeneralExpense } = useGarage();

  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState("ALUGUEL_CONDOMINIO");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [dueDate, setDueDate] = useState("");
  const [isRecurring, setIsRecurring] = useState(true);

  const totalExpenses = generalExpenses.reduce((acc, ge) => acc + ge.amount, 0);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description || !amount || Number(amount) <= 0) return;

    await addGeneralExpense({
      category,
      description,
      amount: Number(amount),
      dueDate: dueDate || new Date().toISOString().split("T")[0],
      isRecurring,
    });

    setDescription("");
    setAmount("");
    setDueDate("");
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">
            Despesas Gerais da Garagem
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Custos fixos operacionais (Aluguel, Anúncios Webmotors, Energia, Softwares) que impactam o DRE.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setModalOpen(true)}
          className="bg-brand hover:bg-brand text-white font-semibold text-xs gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Nova Despesa Fixa</span>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border bg-surface/60">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-text-muted">Total Mensal Fixado</span>
            <CardTitle className="text-2xl font-bold text-warning">
              {formatCurrency(totalExpenses)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-xs text-text-muted">
              {generalExpenses.length} custos cadastrados
            </span>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface/60">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-text-muted">Maior Custo</span>
            <CardTitle className="text-lg font-bold text-text">
              Aluguel do Pátio
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-xs text-text-muted font-semibold">
              R$ 4.500,00 / mês
            </span>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface/60">
          <CardHeader className="pb-2">
            <span className="text-xs font-medium text-text-muted">Impacto no Pátio</span>
            <CardTitle className="text-lg font-bold text-success">
              Controlado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-xs text-text-muted">
              Despesas diluídas no DRE mensal
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Expenses Table */}
      <Card className="border-border bg-surface/60">
        <CardHeader>
          <CardTitle className="text-sm font-bold text-text">
            Lançamentos de Gastos Gerais
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-canvas/40 text-xs">
            {generalExpenses.map((ge) => (
              <div
                key={ge.id}
                className="p-3.5 flex items-center justify-between hover:bg-surface/40 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-text">{ge.description}</span>
                    <span className="rounded bg-surface-raised px-2 py-0.5 text-[10px] text-text-muted font-mono">
                      {ge.category}
                    </span>
                    {ge.isRecurring && (
                      <span className="rounded bg-brand/10 text-brand px-2 py-0.5 text-[10px] border border-brand/20">
                        Recorrente Mensal
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Vencimento: {formatDate(ge.dueDate)}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-sm font-bold text-text block">
                    {formatCurrency(ge.amount)}
                  </span>
                  <span className="text-[10px] text-success font-medium">
                    {ge.isPaid ? "Pago" : "A Pagar"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Add Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Cadastrar Nova Despesa Geral"
        description="Lançamento de custos fixos que incidem sobre o resultado operacional da loja."
      >
        <form onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="text-xs font-medium text-text-muted block mb-1">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-border bg-canvas/80 px-3 py-1 text-xs text-text focus:outline-none focus:ring-1 focus:ring-brand"
            >
              <option value="ALUGUEL_CONDOMINIO">Aluguel & Condomínio do Pátio</option>
              <option value="MARKETING_ANUNCIOS">Marketing & Anúncios (Webmotors/iCarros)</option>
              <option value="SISTEMAS_SOFTWARES">Softwares & Sistemas</option>
              <option value="ENERGIA_AGUA_INTERNET">Energia, Água & Conectividade</option>
              <option value="SALARIOS_EQUIPE">Salários & Folha Fixa</option>
              <option value="OUTROS">Outros Custos Gerais</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-text-muted block mb-1">
              Descrição
            </label>
            <Input
              placeholder="Ex: Mensalidade Webmotors"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-text-muted block mb-1">
                Valor (R$)
              </label>
              <Input
                type="number"
                step="0.01"
                placeholder="Ex: 2200"
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value === "" ? "" : parseFloat(e.target.value))
                }
                required
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-text-muted block mb-1">
                Data de Vencimento
              </label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-brand hover:bg-brand text-white font-semibold"
            >
              Salvar Despesa
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
