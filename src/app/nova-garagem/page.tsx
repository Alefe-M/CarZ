"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { slugify } from "@/lib/garage-slugs";

const campo =
  "mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none";
const rotulo = "block text-xs font-medium uppercase tracking-wide text-zinc-400";

export default function NovaGaragemPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditado, setSlugEditado] = useState(false);
  const [documentCnpjCpf, setDocumentCnpjCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function onNameChange(valor: string) {
    setName(valor);
    if (!slugEditado) setSlug(slugify(valor));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setEnviando(true);

    const body = {
      name,
      slug: slug || slugify(name),
      documentCnpjCpf: documentCnpjCpf || undefined,
      phone: phone || undefined,
      email: email || "",
      city: city || undefined,
      state: state ? state.toUpperCase() : undefined,
    };

    try {
      const response = await fetch("/api/v1/garages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível criar a garagem.");
        return;
      }

      router.replace(`/${data.slug}`);
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-100">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 shadow-xl">
        <h1 className="text-xl font-semibold">Nova garagem</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Você será o administrador (OWNER) desta garagem. Pode criar quantas garagens precisar.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className={rotulo} htmlFor="name">Nome da garagem *</label>
            <input
              id="name"
              className={campo}
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              required
              minLength={2}
              placeholder="Ex.: Alpha Motors Revenda"
            />
          </div>

          <div>
            <label className={rotulo} htmlFor="slug">Endereço no sistema *</label>
            <input
              id="slug"
              className={campo}
              value={slug}
              onChange={(e) => {
                setSlugEditado(true);
                setSlug(e.target.value.toLowerCase());
              }}
              required
              minLength={2}
              pattern="[a-z0-9-]+"
              title="Use apenas letras minúsculas, números e hífens"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Será usado na URL: /{slug || "sua-garagem"}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={rotulo} htmlFor="doc">CNPJ / CPF</label>
              <input id="doc" className={campo} value={documentCnpjCpf} onChange={(e) => setDocumentCnpjCpf(e.target.value)} />
            </div>
            <div>
              <label className={rotulo} htmlFor="phone">Telefone</label>
              <input id="phone" className={campo} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className={rotulo} htmlFor="email">E-mail</label>
              <input id="email" type="email" className={campo} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className={rotulo} htmlFor="city">Cidade</label>
                <input id="city" className={campo} value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <label className={rotulo} htmlFor="state">UF</label>
                <input id="state" className={campo} maxLength={2} value={state} onChange={(e) => setState(e.target.value)} />
              </div>
            </div>
          </div>

          {erro && (
            <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">
              {erro}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-200">Voltar</Link>
            <button
              type="submit"
              disabled={enviando}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {enviando ? "Criando..." : "Criar garagem"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
