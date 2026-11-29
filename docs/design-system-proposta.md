# CarZ — Proposta de sistema de design

Status: **proposta para revisão**. Nenhuma tela foi alterada ainda.

## 1. Diagnóstico (medido no código)

| Achado | Medida | Por que pesa |
| :--- | :--- | :--- |
| Cores fixas do Tailwind em vez de tokens | 850 ocorrências em 27 de 30 arquivos `.tsx` | O tema (`globals.css`) define variáveis, mas as telas não as usam. Mudar a marca exige editar dezenas de arquivos. |
| Muitos acentos competindo | 7 famílias de cor de destaque: blue, emerald, amber, violet, cyan, rose, purple | Sem hierarquia. Tudo parece importante, e nada se destaca. |
| Texto muito pequeno | `text-xs` em 184 lugares | Legibilidade ruim em celular e leitura cansativa em tabelas. |
| Rótulos em caixa alta com espaçamento largo | 14 `uppercase` e 11 `tracking-wide/wider` | Padrão visual típico de templates gerados. |
| Tema apenas escuro, sem variante | Zero variantes de tema claro | Limita uso em ambientes claros e em impressão. |
| Brilhos e desfoques decorativos | 13 usos de `backdrop-blur`/`blur`, sombras coloridas (`shadow-emerald`, `shadow-blue`) | Efeito decorativo que não comunica informação. |
| Estados de carregamento fracos | "Carregando…" em texto puro em 2 arquivos | Sem estrutura da tela enquanto os dados chegam. |
| Componentes base com variantes demais | `Button` tem 8 variantes, três delas de cor própria (emerald, amber, purple) | Cada tela escolhe uma cor diferente para a mesma ação. |

Não há emojis nos textos da interface. Isso é bom e deve ser mantido.

## 2. Princípios

1. **Uma cor de marca, cores de status e neutros.** Nada além disso.
2. **Informação antes de decoração.** Sombra, brilho e gradiente só quando comunicam algo (ex.: foco, sobreposição).
3. **Legibilidade primeiro.** Corpo de texto de 14px no mínimo; números com fonte tabular.
4. **Frases curtas e em sentença normal.** Rótulos sem caixa alta forçada.
5. **Estados completos.** Cada tela tem estados de carregamento, vazio, erro e sucesso.
6. **Tokens, não valores.** Telas usam nomes semânticos (`text-primary`, `surface`), nunca `zinc-800`.

## 3. Tokens

### 3.1 Cor (semântica)

| Token | Uso | Exemplo no tema escuro |
| :--- | :--- | :--- |
| `canvas` | fundo da página | quase preto neutro |
| `surface` | cartões e painéis | um degrau acima do canvas |
| `surface-raised` | modais, menus | um degrau acima do surface |
| `border` | divisórias e bordas | um tom neutro discreto |
| `text` | texto principal | quase branco |
| `text-muted` | texto secundário, rótulos | cinza médio |
| `brand` | ação principal, foco, seleção | **uma** cor (ver decisão D1) |
| `success` | vendido, pago, positivo | verde contido |
| `warning` | pendente, atenção | âmbar contido |
| `danger` | erro, prejuízo, exclusão | vermelho contido |
| `info` | em preparação | azul-cinza, distinto da marca |

Regra de contraste: texto normal com pelo menos 4,5:1 e texto grande com 3:1 (WCAG AA), nos dois temas.

### 3.2 Estados do veículo (mapeamento fixo)

| Status | Cor semântica | Justificativa |
| :--- | :--- | :--- |
| PREPARACAO | `info` | Em andamento, sem decisão ainda |
| A_VENDA | `brand` | Pronto e anunciado |
| VENDIDO | `success` | Concluído |

Hoje cada tela escolhe cores diferentes para os mesmos status. O mapeamento deve ficar em um único lugar.

### 3.3 Tipografia

- Escala com 5 tamanhos: 12 (apenas metadados), 14 (corpo e tabelas), 16 (texto de destaque), 20 (títulos de seção), 28 (título de página).
- Remover `text-xs` como tamanho de corpo. Ele fica restrito a metadados.
- Números em `tabular-nums` para valores monetários e tabelas.
- Fonte: trocar a pilha do sistema por uma fonte com `next/font` (ex.: Inter), para ter aparência consistente entre Windows, macOS e Android (decisão D3).
- Rótulos: sentença normal, peso 500. Sem `uppercase` e sem `tracking-widest`.

### 3.4 Espaçamento e forma

- Grade de 4px. Espaçamentos usados: 4, 8, 12, 16, 24, 32.
- Raio: três valores. `md` (8px) para controles, `lg` (12px) para cartões e modais. `full` só para avatares e indicadores de status.
- Bordas de 1px, sem sombra em cartões. Sombra só em menus e modais.

### 3.5 Movimento

- Transições de 150ms apenas em cor e opacidade.
- Remover `active:scale-[0.98]` e as animações de entrada dos modais (`animate-in`, `zoom-in-95`). Elas são decorativas e atrapalham quem usa a tela repetidamente.

## 4. Componentes

| Componente | Mudança proposta |
| :--- | :--- |
| `Button` | Reduzir a 4 variantes: `primary`, `secondary`, `ghost`, `danger`. Remover `emerald`, `amber` e `purple`. Um único tamanho de altura por contexto. |
| `Card` | Fundo `surface`, borda `border`, sem gradiente, sem sombra. Cabeçalho com título em 16px e descrição em `text-muted`. |
| `Badge` | Quatro tons semânticos (`brand`, `success`, `warning`, `danger`, `info`). Sem `rounded-full` em rótulos de texto. |
| `Input`, `Select` | Rótulo acima do campo em sentença normal, mensagem de erro abaixo, foco com anel `brand`. |
| `Modal` | Fundo `surface-raised`, sem blur do fundo, sem animação de zoom. |
| `Table` (novo) | Cabeçalho em `text-muted`, linhas com divisória, valores alinhados à direita e em `tabular-nums`. Substitui listas improvisadas. |
| `KpiCard` (novo) | Rótulo, valor grande e variação. Um único padrão para todos os indicadores. |
| `PageHeader` (novo) | Título, descrição curta e ações principais alinhadas à direita. |
| `EmptyState` (novo) | Ícone discreto, frase curta e ação principal. Usado em listas sem dados. |
| `Skeleton` (novo) | Substitui o "Carregando…" em texto puro. |
| `StatusBadge` (novo) | Único ponto de mapeamento de status de veículo e de pagamento (seção 3.2). |

## 5. Tom e conteúdo

- Frases de ação diretas: "Criar garagem", "Registrar venda". Evitar "Comece agora" e variações de marketing.
- Mensagens de erro dizem o que aconteceu e o que fazer. Ex.: "A placa já está cadastrada nesta garagem. Verifique o veículo existente."
- Nada de frases de efeito em telas de trabalho.

## 6. Itens que deixam a interface com cara de IA (para remover)

- Acentos de cor em excesso (sete famílias hoje).
- Rótulos em caixa alta com espaçamento largo.
- Texto de 12px usado como corpo.
- Brilho, desfoque e sombra colorida.
- Animações de entrada em todo elemento.
- Cartões idênticos em grade, sem hierarquia entre o principal e o secundário.

## 7. Ordem de implementação

1. **Tokens** em `globals.css` e `tailwind.config.ts`, sem mudar nenhuma tela. Validar que o build passa.
2. **Componentes base** (Button, Card, Badge, Input, Select, Modal). Verificar em uma tela de teste.
3. **Migração de cores fixas**, com tabela de equivalência (ex.: `zinc-900` → `surface`, `zinc-100` → `text`, `blue-500` → `brand`). Feita por script e revisada em diff.
4. **Telas principais**: login, dashboard, veículos (lista e detalhe), vendas, relatórios, nova garagem.
5. **Estados**: skeleton, vazio e erro em todas as listas.
6. **Revisão em celular** (390px) e em desktop (1440px), com capturas antes e depois.

Cada etapa é um commit separado.

## 8. Validação

- Capturas de tela antes e depois de cada tela principal, em desktop e celular.
- Verificação de contraste com ferramenta automática nos dois temas (quando o tema claro existir).
- Teste de regressão visual nas telas principais antes de publicar.
- Build e `npm test` passando em cada commit.

## 9. Decisões que precisam de você

- **D1. Cor da marca.** Mantenho o azul atual (`#3B82F6` aproximado) ou escolho outra? Recomendo manter um único tom, sem gradiente.
- **D2. Tema.** Só escuro, como hoje, ou escuro e claro? O tema claro custa mais trabalho, mas é útil para impressão e uso em pátio com sol.
- **D3. Fonte.** Inter ou outra? Inter é neutra e legível em tabelas.
- **D4. Logotipo.** Existe marca oficial ou o nome "CarZ" é só texto por enquanto?
- **D5. Densidade.** Tabelas compactas (para quem usa muitos dados) ou mais arejadas (para leitura casual)?

## 10. Fora de escopo nesta proposta

- Mudança de fluxos e de funcionalidades.
- Integração com o Stitch ou outra ferramenta de prototipagem (ver a conversa anterior: pode ser usada depois, para comparar direções).
