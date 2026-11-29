"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useGarage } from "@/context/GarageContext";

type Aba = "equipe" | "dados" | "auditoria";
type Papel = "OWNER" | "ADMIN" | "GERENTE" | "VENDEDOR" | "MECANICO" | "VIEWER";

const PAPEIS: { valor: Papel; rotulo: string }[] = [
  { valor: "OWNER", rotulo: "Proprietário" },
  { valor: "ADMIN", rotulo: "Administrador" },
  { valor: "GERENTE", rotulo: "Gerente" },
  { valor: "VENDEDOR", rotulo: "Vendedor" },
  { valor: "MECANICO", rotulo: "Mecânico" },
  { valor: "VIEWER", rotulo: "Visualizador" },
];

const rotuloPapel = (p: string) => PAPEIS.find((x) => x.valor === p)?.rotulo ?? p;

/** Espelha a regra do servidor: só o OWNER atribui OWNER ou ADMIN; o ADMIN atribui papéis abaixo dele. */
function papeisAtribuiveis(ator: string): Papel[] {
  if (ator === "OWNER") return PAPEIS.map((p) => p.valor);
  if (ator === "ADMIN") return ["GERENTE", "VENDEDOR", "MECANICO", "VIEWER"];
  return [];
}

interface Membro {
  userId: string;
  name: string;
  email: string;
  role: Papel;
  joinedAt: string;
}

const campo =
  "mt-1 w-full rounded-md border border-border bg-canvas/80 px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-brand";
const rotulo = "block text-sm font-medium text-text-muted";
const botao =
  "inline-flex h-9 items-center rounded-md bg-brand px-3 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";
const botaoSecundario =
  "inline-flex h-9 items-center rounded-md border border-border px-3 text-sm text-text hover:bg-surface-raised disabled:opacity-50";

function Aviso({ tipo, children }: { tipo: "erro" | "ok"; children: React.ReactNode }) {
  const cor =
    tipo === "erro"
      ? "border-danger/30 bg-danger/10 text-danger"
      : "border-success/30 bg-success/10 text-success";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-md border px-3 py-2 text-sm ${cor}`}>
      {children}
    </p>
  );
}

export default function AdministracaoPage() {
  const { garage, refresh } = useGarage();
  const [aba, setAba] = useState<Aba>("equipe");
  const podeAdministrar = garage.role === "OWNER" || garage.role === "ADMIN";

  if (!podeAdministrar) {
    return (
      <div className="rounded-lg border border-border bg-surface p-6 text-sm text-text-muted">
        A administração da garagem é restrita a proprietários e administradores.
      </div>
    );
  }

  const abas: { valor: Aba; rotulo: string }[] = [
    { valor: "equipe", rotulo: "Equipe" },
    { valor: "dados", rotulo: "Dados da garagem" },
    { valor: "auditoria", rotulo: "Auditoria" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Administração</h1>
        <p className="mt-1 text-sm text-text-muted">
          Gerencie a equipe, os dados e o histórico de alterações de {garage.name}.
        </p>
      </div>

      <div role="tablist" className="flex gap-1 border-b border-border">
        {abas.map((a) => (
          <button
            key={a.valor}
            role="tab"
            aria-selected={aba === a.valor}
            onClick={() => setAba(a.valor)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              aba === a.valor ? "border-brand text-text" : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba === "equipe" && <AbaEquipe garageId={garage.id} papelAtor={garage.role} />}
      {aba === "dados" && <AbaDados garageId={garage.id} onSalvo={refresh} />}
      {aba === "auditoria" && <AbaAuditoria garageId={garage.id} />}
    </div>
  );
}

function AbaEquipe({ garageId, papelAtor }: { garageId: string; papelAtor: string }) {
  const [membros, setMembros] = useState<Membro[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [papelConvite, setPapelConvite] = useState<Papel>("VENDEDOR");
  const [linkConvite, setLinkConvite] = useState<string | null>(null);
  const atribuiveis = papeisAtribuiveis(papelAtor);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/v1/garages/${garageId}/members`);
    if (!r.ok) {
      setErro((await r.json().catch(() => ({}))).error || "Não foi possível carregar a equipe.");
      return;
    }
    setMembros(await r.json());
  }, [garageId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const alterarPapel = async (m: Membro, role: Papel) => {
    setErro(null);
    setOk(null);
    const r = await fetch(`/api/v1/garages/${garageId}/members/${m.userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErro(corpo.error || "Não foi possível alterar o papel.");
      return;
    }
    setOk(`Papel de ${m.name} alterado para ${rotuloPapel(role)}.`);
    carregar();
  };

  const remover = async (m: Membro) => {
    if (!window.confirm(`Remover ${m.name} da garagem? A pessoa perde o acesso imediatamente.`)) return;
    setErro(null);
    setOk(null);
    const r = await fetch(`/api/v1/garages/${garageId}/members/${m.userId}`, { method: "DELETE" });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErro(corpo.error || "Não foi possível remover o membro.");
      return;
    }
    setOk(`${m.name} foi removido da garagem.`);
    carregar();
  };

  const convidar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setOk(null);
    setLinkConvite(null);
    const r = await fetch(`/api/v1/garages/${garageId}/members/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: papelConvite }),
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErro(corpo.error || "Não foi possível criar o convite.");
      return;
    }
    setLinkConvite(`${window.location.origin}/convite?token=${corpo.token}`);
    setEmail("");
  };

  return (
    <div className="space-y-6">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {ok && <Aviso tipo="ok">{ok}</Aviso>}

      <section className="rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-4 py-3 text-sm font-medium text-text">
          Membros ({membros.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">Nome</th>
                <th className="px-4 py-2 font-medium">E-mail</th>
                <th className="px-4 py-2 font-medium">Papel</th>
                <th className="px-4 py-2 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {membros.map((m) => {
                const podeMudar = atribuiveis.length > 0 && (m.role !== "OWNER" || papelAtor === "OWNER");
                return (
                  <tr key={m.userId} className="border-b border-border last:border-0">
                    <td className="px-4 py-2 text-text">{m.name}</td>
                    <td className="px-4 py-2 text-text-muted">{m.email}</td>
                    <td className="px-4 py-2">
                      {podeMudar ? (
                        <select
                          aria-label={`Papel de ${m.name}`}
                          value={m.role}
                          onChange={(e) => alterarPapel(m, e.target.value as Papel)}
                          className="h-8 rounded-md border border-border bg-canvas/80 px-2 text-sm text-text"
                        >
                          {[m.role, ...atribuiveis.filter((p) => p !== m.role)].map((p) => (
                            <option key={p} value={p}>
                              {rotuloPapel(p)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-text-muted">{rotuloPapel(m.role)}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {podeMudar && (
                        <button onClick={() => remover(m)} className="text-sm text-danger hover:opacity-80">
                          Remover
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-medium text-text">Convidar membro</h2>
        <p className="mt-1 text-sm text-text-muted">
          O convite gera um link válido por 7 dias. Envie o link à pessoa; ela entra com o próprio e-mail para aceitar.
        </p>
        <form onSubmit={convidar} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
          <div>
            <label htmlFor="convite-email" className={rotulo}>
              E-mail
            </label>
            <input
              id="convite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={campo}
              placeholder="pessoa@exemplo.com"
            />
          </div>
          <div>
            <label htmlFor="convite-papel" className={rotulo}>
              Papel
            </label>
            <select
              id="convite-papel"
              value={papelConvite}
              onChange={(e) => setPapelConvite(e.target.value as Papel)}
              className={campo}
            >
              {atribuiveis.map((p) => (
                <option key={p} value={p}>
                  {rotuloPapel(p)}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={atribuiveis.length === 0} className={botao}>
            Gerar convite
          </button>
        </form>
        {linkConvite && (
          <div className="mt-4 space-y-2">
            <Aviso tipo="ok">Convite criado. Copie o link abaixo: ele não será exibido novamente.</Aviso>
            <div className="flex gap-2">
              <input readOnly value={linkConvite} className={campo} onFocus={(e) => e.currentTarget.select()} />
              <button onClick={() => navigator.clipboard?.writeText(linkConvite)} className={botaoSecundario}>
                Copiar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function AbaDados({ garageId, onSalvo }: { garageId: string; onSalvo: () => Promise<void> }) {
  const { garage } = useGarage();
  const [form, setForm] = useState({
    name: garage.name ?? "",
    documentCnpjCpf: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
  });
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Carrega os dados atuais antes de permitir edição: salvar com campos vazios apagaria os dados.
  useEffect(() => {
    fetch(`/api/v1/garages/${garageId}`)
      .then(async (r) => {
        const corpo = await r.json().catch(() => ({}));
        if (!r.ok) return setErro(corpo.error || "Não foi possível carregar os dados da garagem.");
        setForm({
          name: corpo.name ?? "",
          documentCnpjCpf: corpo.documentCnpjCpf ?? "",
          phone: corpo.phone ?? "",
          email: corpo.email ?? "",
          address: corpo.address ?? "",
          city: corpo.city ?? "",
          state: corpo.state ?? "",
        });
        setCarregado(true);
      })
      .catch(() => setErro("Falha de conexão ao carregar os dados da garagem."));
  }, [garageId]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setOk(null);
    setSalvando(true);
    try {
      const r = await fetch(`/api/v1/garages/${garageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const corpo = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(corpo.error || "Não foi possível salvar os dados.");
        return;
      }
      await onSalvo();
      setOk("Dados da garagem atualizados.");
    } finally {
      setSalvando(false);
    }
  };

  const campoTexto = (nome: keyof typeof form, rot: string, tipo = "text", extra: Record<string, unknown> = {}) => (
    <div>
      <label htmlFor={`g-${nome}`} className={rotulo}>
        {rot}
      </label>
      <input
        id={`g-${nome}`}
        type={tipo}
        value={form[nome]}
        onChange={(e) => setForm({ ...form, [nome]: e.target.value })}
        className={campo}
        {...extra}
      />
    </div>
  );

  return (
    <form onSubmit={salvar} className="space-y-4 rounded-lg border border-border bg-surface p-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {ok && <Aviso tipo="ok">{ok}</Aviso>}
      <p className="text-sm text-text-muted">
        O endereço no sistema ({garage.slug}) não muda, para não quebrar os links existentes.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {campoTexto("name", "Nome da garagem", "text", { required: true, minLength: 2 })}
        {campoTexto("documentCnpjCpf", "CNPJ / CPF")}
        {campoTexto("phone", "Telefone")}
        {campoTexto("email", "E-mail", "email")}
        {campoTexto("address", "Endereço")}
        {campoTexto("city", "Cidade")}
        {campoTexto("state", "UF", "text", { maxLength: 2 })}
      </div>
      <div className="flex justify-end">
        <button type="submit" disabled={salvando || !carregado} className={botao}>
          {salvando ? "Salvando…" : "Salvar dados"}
        </button>
      </div>
    </form>
  );
}

const ACOES = [
  { valor: "", rotulo: "Todas as ações" },
  { valor: "CREATE", rotulo: "Criações" },
  { valor: "UPDATE", rotulo: "Alterações" },
  { valor: "UPDATE_STATUS", rotulo: "Mudanças de status" },
  { valor: "ROLE_CHANGE", rotulo: "Mudanças de papel" },
  { valor: "MEMBER_REMOVE", rotulo: "Remoções de membro" },
  { valor: "INVITE_CREATE", rotulo: "Convites criados" },
  { valor: "INVITE_ACCEPT", rotulo: "Convites aceitos" },
  { valor: "VIEW", rotulo: "Consultas à auditoria" },
];

interface ItemAuditoria {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: string | null;
  usuario: { name: string; email: string } | null;
  before: unknown;
  after: unknown;
}

function AbaAuditoria({ garageId }: { garageId: string }) {
  const [itens, setItens] = useState<ItemAuditoria[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [acao, setAcao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const tamanho = 25;

  useEffect(() => {
    const qs = new URLSearchParams({ pagina: String(pagina), tamanho: String(tamanho) });
    if (acao) qs.set("acao", acao);
    fetch(`/api/v1/garages/${garageId}/audit?${qs}`)
      .then(async (r) => {
        const corpo = await r.json().catch(() => ({}));
        if (!r.ok) {
          setErro(corpo.error || "Não foi possível carregar a auditoria.");
          return;
        }
        setErro(null);
        setItens(corpo.itens);
        setTotal(corpo.total);
      })
      .catch(() => setErro("Falha de conexão ao carregar a auditoria."));
  }, [garageId, pagina, acao]);

  const paginas = Math.max(1, Math.ceil(total / tamanho));

  return (
    <div className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="audit-acao" className="text-sm text-text-muted">
          Filtrar por ação
        </label>
        <select
          id="audit-acao"
          value={acao}
          onChange={(e) => {
            setAcao(e.target.value);
            setPagina(1);
          }}
          className="h-9 rounded-md border border-border bg-canvas/80 px-3 text-sm text-text"
        >
          {ACOES.map((a) => (
            <option key={a.valor} value={a.valor}>
              {a.rotulo}
            </option>
          ))}
        </select>
        <span className="ml-auto text-sm text-text-muted">{total} registros</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="text-left text-text-muted">
            <tr className="border-b border-border">
              <th className="px-4 py-2 font-medium">Data</th>
              <th className="px-4 py-2 font-medium">Usuário</th>
              <th className="px-4 py-2 font-medium">Ação</th>
              <th className="px-4 py-2 font-medium">Entidade</th>
              <th className="px-4 py-2 font-medium">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {itens.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-text-muted">
                  Nenhum registro para este filtro.
                </td>
              </tr>
            )}
            {itens.map((i) => (
              <tr key={i.id} className="border-b border-border align-top last:border-0">
                <td className="whitespace-nowrap px-4 py-2 text-text-muted">
                  {new Date(i.createdAt).toLocaleString("pt-BR")}
                </td>
                <td className="px-4 py-2 text-text">{i.usuario?.name ?? "Sistema"}</td>
                <td className="px-4 py-2 text-text">{i.action}</td>
                <td className="px-4 py-2 text-text-muted">{i.entity}</td>
                <td className="px-4 py-2">
                  <code className="block max-w-md truncate text-xs text-text-muted">
                    {JSON.stringify(i.after ?? i.before ?? {})}
                  </code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button className={botaoSecundario} disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
          Anterior
        </button>
        <span className="text-sm text-text-muted">
          Página {pagina} de {paginas}
        </span>
        <button className={botaoSecundario} disabled={pagina >= paginas} onClick={() => setPagina((p) => p + 1)}>
          Próxima
        </button>
      </div>
    </div>
  );
}
