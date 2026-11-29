"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

type Estado = "carregando" | "aceito" | "sem-sessao" | "erro";

/** Aceite de convite por link. Exige sessão; sem ela, orienta a entrar e tentar de novo. */
export default function ConvitePage() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setEstado("erro");
      setMensagem("Link de convite inválido.");
      return;
    }
    fetch("/api/v1/invites/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const corpo = await r.json().catch(() => ({}));
        if (r.status === 401) return setEstado("sem-sessao");
        if (!r.ok) {
          setEstado("erro");
          return setMensagem(corpo.error || "Não foi possível aceitar o convite.");
        }
        setEstado("aceito");
      })
      .catch(() => {
        setEstado("erro");
        setMensagem("Falha de conexão. Tente novamente.");
      });
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6 text-text">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6">
        <h1 className="text-lg font-semibold">Convite para garagem</h1>

        {estado === "carregando" && <p className="mt-3 text-sm text-text-muted">Verificando o convite…</p>}

        {estado === "aceito" && (
          <>
            <p className="mt-3 text-sm text-text-muted">Convite aceito. Você já faz parte da equipe.</p>
            <Link href="/" className="mt-5 inline-flex h-10 items-center rounded-md bg-brand px-4 text-sm font-medium text-white">
              Abrir o sistema
            </Link>
          </>
        )}

        {estado === "sem-sessao" && (
          <>
            <p className="mt-3 text-sm text-text-muted">
              Entre com o e-mail que recebeu o convite e, depois, abra este link de novo.
            </p>
            <Link href="/login" className="mt-5 inline-flex h-10 items-center rounded-md bg-brand px-4 text-sm font-medium text-white">
              Entrar
            </Link>
          </>
        )}

        {estado === "erro" && (
          <p role="alert" className="mt-3 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            {mensagem}
          </p>
        )}
      </div>
    </main>
  );
}
