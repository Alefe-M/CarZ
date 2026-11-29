"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ComboboxProps {
  id?: string;
  label?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}

/** Limite de itens desenhados de uma vez. Digitar refina a lista. */
const MAX_VISIVEIS = 80;

/** Texto sem acentos e em minúsculas, para a busca não depender de acentuação. */
export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/**
 * Campo com busca: digite para filtrar a lista. Navegação por teclado segue o padrão
 * ARIA combobox (setas, Enter, Esc). Usado somente em listas longas.
 */
export function Combobox({
  id,
  label,
  options,
  value,
  onChange,
  placeholder = "Digite para buscar",
  emptyText = "Nenhum resultado",
  disabled,
  required,
  className,
}: ComboboxProps) {
  const reactId = React.useId();
  const campoId = id ?? reactId;
  const listaId = `${campoId}-lista`;
  const raiz = React.useRef<HTMLDivElement>(null);

  const selecionado = options.find((o) => o.value === value);
  const [consulta, setConsulta] = React.useState<string | null>(null);
  const [aberto, setAberto] = React.useState(false);
  const [ativo, setAtivo] = React.useState(0);

  const termo = normalizarBusca(consulta ?? "");
  const filtradas = React.useMemo(
    () => (termo ? options.filter((o) => normalizarBusca(o.label).includes(termo)) : options),
    [options, termo]
  );
  const visiveis = filtradas.slice(0, MAX_VISIVEIS);

  React.useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        setAberto(false);
        setConsulta(null);
      }
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  const escolher = (opcao: ComboboxOption) => {
    onChange(opcao.value);
    setConsulta(null);
    setAberto(false);
  };

  const teclado = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!aberto && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setAberto(true);
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAtivo((i) => Math.min(i + 1, Math.max(visiveis.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAtivo((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && aberto && visiveis[ativo]) {
      e.preventDefault();
      escolher(visiveis[ativo]);
    } else if (e.key === "Escape") {
      setAberto(false);
      setConsulta(null);
    }
  };

  return (
    <div ref={raiz} className={cn("relative w-full space-y-1.5", className)}>
      {label && (
        <label htmlFor={campoId} className="block text-sm font-medium text-text-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={campoId}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={listaId}
          aria-autocomplete="list"
          aria-activedescendant={aberto && visiveis[ativo] ? `${campoId}-${ativo}` : undefined}
          autoComplete="off"
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          value={consulta ?? selecionado?.label ?? ""}
          onFocus={() => {
            setAberto(true);
            setAtivo(0);
          }}
          onChange={(e) => {
            setConsulta(e.target.value);
            setAberto(true);
            setAtivo(0);
          }}
          onKeyDown={teclado}
          className="flex h-9 w-full rounded-lg border border-border bg-canvas/80 px-3 pr-9 py-1 text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50"
        />
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
        />
      </div>

      {aberto && !disabled && (
        <ul
          id={listaId}
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {visiveis.length === 0 ? (
            <li className="px-3 py-2 text-sm text-text-muted">{emptyText}</li>
          ) : (
            visiveis.map((opcao, i) => (
              <li
                key={opcao.value}
                id={`${campoId}-${i}`}
                role="option"
                aria-selected={opcao.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(opcao);
                }}
                onMouseEnter={() => setAtivo(i)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5 text-sm",
                  i === ativo ? "bg-surface-raised text-text" : "text-text-muted",
                  opcao.value === value && "font-medium text-text"
                )}
              >
                <span className="truncate">{opcao.label}</span>
                {opcao.hint && <span className="shrink-0 text-xs text-text-muted">{opcao.hint}</span>}
              </li>
            ))
          )}
          {filtradas.length > MAX_VISIVEIS && (
            <li className="px-3 py-2 text-xs text-text-muted">
              Mostrando {MAX_VISIVEIS} de {filtradas.length}. Digite mais para refinar.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
