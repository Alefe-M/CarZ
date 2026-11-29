# CarZ — Análise crítica do projeto e proposta de melhorias para PRD

> Status: rascunho para discussão. Nenhum código foi alterado.
> Base: leitura do repositório (branch `claude/project-analysis-improvements-dfa508`), `openspec/` e verificações locais (`npm run test:calc`, `tsc --noEmit`, `npm audit --omit=dev`).

---

## 1. Resumo executivo

O CarZ é um SaaS multi-tenant para garagens e revendas de seminovos: cadastro de veículos, lançamento de gastos por veículo (peças × mão de obra × taxas), funil de 3 etapas (`PREPARACAO → A_VENDA → VENDIDO`), venda com trade-in e apuração de lucro/DRE.

**Veredito:** a base de domínio está bem pensada (custo acumulado, separação peças/mão de obra, transições de status, `Decimal` para dinheiro, `garageId` em todas as consultas de serviço). Porém o projeto está em um estágio de **protótipo avançado**, não de produto pronto para uso por uma garagem real. Os principais problemas são:

1. **Controle de acesso por papel não corresponde à especificação** e vaza dados sensíveis (preço de venda, lucro e CPF de cliente) para perfis que não deveriam vê-los.
2. **Não há como gerir membros da garagem** (convites/roles só existem via seed), então o RBAC é inoperante na prática.
3. **Os números financeiros são calculados em dois lugares com regras diferentes.** A DRE do servidor (`DashboardService`) não é usada pela interface; a interface calcula o resultado no cliente, sobre todo o histórico, ignorando comissões e impostos.
4. **O fluxo de trade-in tem falhas de regra de negócio e de integridade**: dados fictícios são gravados no banco, a venda falha se a placa já existir na garagem, e o valor de avaliação do carro na troca não tem nenhuma trava (permite manipular a margem).
5. **Não há auditoria nem correção**: despesas, vendas e clientes não podem ser editados nem estornados, e o requisito de auditoria da especificação não foi implementado.
6. **Qualidade de engenharia**: testes são scripts ad hoc sem CI, cobrindo apenas o motor de cálculo; `npm audit` aponta vulnerabilidade crítica e altas em dependências.

Recomendo tratar **P0 (segurança, RBAC, integridade financeira e auditoria)** como pré-condição de qualquer piloto com dados reais. Dados de clientes (CPF, telefone) e valores de venda já são tratados pelo sistema, então isso não é um tema “futuro”.

---

## 2. Entendimento do projeto

### 2.1 Stack e estrutura

| Camada | Tecnologia | Observação |
| :--- | :--- | :--- |
| Frontend | Next.js 14.2 (App Router), React 18, Tailwind | Páginas `"use client"`; dados carregados por `GarageContext` |
| API | Route Handlers em `src/app/api/v1/...` | Sem `middleware.ts`; autorização feita em cada rota |
| Domínio | `src/lib/services/*.ts`, `src/lib/calculations.ts`, `src/lib/vehicle-lifecycle.ts` | Serviços estáticos com Prisma |
| Dados | PostgreSQL 16 + Prisma 5 | Uma migração (`init`); `docker-compose.yml` local |
| Auth | JWT em cookie `carz_session` (HS256, 8h), bcrypt | Sem revogação, sem rate limit |
| Integração | API FIPE (Parallelum) via proxy próprio | Cache em memória por processo, TTL 24h |
| Especificação | `openspec/` (11 documentos + OpenAPI) | Documento de referência de negócio |

Módulos de domínio: garagens/membros (parcial), clientes, veículos, despesas por veículo, despesas gerais, vendas, dashboard/DRE, FIPE.

### 2.2 Estado de implementação versus especificação

| Capacidade | Especificada em | Situação no código |
| :--- | :--- | :--- |
| Login e sessão | 11 | Implementado (sem rate limit/revogação) |
| Criar garagem (criador vira OWNER) | 01 | Implementado |
| Convidar / remover membros e trocar papéis | 01, 02 (`GarageInvite`) | **Não implementado** — só existe o modelo e seed |
| RBAC por rota | 01 (matriz de papéis) | Implementado de forma **parcial e divergente** (ver C1) |
| Cadastro de veículo, funil de 3 etapas | 01, 04 | Implementado |
| Despesas por veículo (peças/MO/total) | 03 | Implementado, com validação (`superRefine`) |
| Edição/estorno de despesa, veículo, venda | — | **Não implementado** |
| Venda com trade-in | 04 §3 | Implementado com falhas (ver C4) |
| Propostas de venda com aprovação do GERENTE | 01 | **Não implementado** (nenhum modelo/rota) |
| Peças e estoque de peças | `openspec/README.md` cita `Part`/`PartStockMovement` | **Não existe** no schema; `01` diz que não há estoque central — documentação contraditória |
| Dashboard/DRE no servidor | 03 | Implementado em `DashboardService`, **mas sem consumidor** na UI |
| Despesas gerais recorrentes | `GeneralExpense.isRecurring` | Campo existe; **nenhuma geração automática** de recorrência |
| Upload de comprovantes | `receiptFileUrl` | Campo de texto livre; sem armazenamento |
| Trilha de auditoria | 01 (NFR “Auditoria”) | **Não implementado** (só `createdByUserId` em despesa e `sellerUserId` em venda) |

### 2.3 Verificações executadas

- `npm run test:calc` — **15/15 verificações passam** (custo direto, breakdown, lucro/margem/markup, deságio FIPE, parser FIPE, transições de status).
- `tsc --noEmit` — **sem erros**.
- `npm audit --omit=dev` — **4 vulnerabilidades (1 crítica, 3 altas)**: `next` (instalado 14.2.35; o audit indica faixa `<=16.3.0-preview.10` e sugere upgrade major), `zod` (alta; correção indicada é 4.x, quebra de API), `postcss` e `source-map-js` (transitivas). A criticidade precisa ser confirmada no advisory antes de agir, mas o alerta é suficiente para entrar no backlog de P0.
- Não há `.github/` nem pipeline de CI.

---

## 3. Achados críticos (revisão)

Severidade: **Crítico** = vazamento ou perda de dado financeiro/pessoal; **Alto** = regra de negócio quebrada ou risco operacional; **Médio** = dívida que encarece evolução.

### C1 — RBAC diverge da especificação e expõe dados sensíveis — **Crítico**
- `GET /garages/{id}/vehicles` exige apenas `MECANICO` e retorna **todos os veículos de todos os status**, com `sale: true` (preço final, comissão, lucro bruto e líquido). Fonte: `src/app/api/v1/garages/[garageId]/vehicles/route.ts:13` e `VehicleService.listVehicles` (`vehicle.service.ts`, `include: { sale: true }`).
- `GET /garages/{id}/vehicles/{id}` exige `MECANICO` e retorna `sale.customer` (**CPF/CNPJ, telefone, e-mail**) e `sale.sellerUser`. Fonte: `vehicle.service.ts`, `getVehicleById`.
- A especificação (`01-system-overview.md`, §3) diz que o MECÂNICO só visualiza veículos em `PREPARACAO`, e que o VENDEDOR é quem vê o estoque à venda. Hoje a restrição é **por rota**, não por dado.
- Também não há restrição por campo: o mecânico recebe `acquisitionPrice` e margens.

**Por que importa:** um mecânico ou funcionário de pátio consegue ver margem da loja e dados pessoais de compradores — exatamente o tipo de dado que a LGPD exige minimizar.

### C2 — Não é possível gerir membros da garagem — **Crítico** (operacional)
- Não existe rota de convite, aceite, remoção ou troca de papel. `GarageInvite` está no schema mas sem uso. A única criação de `GarageMember` é o criador da garagem (`api/v1/garages/route.ts`).
- Consequência: na prática, cada garagem tem um único usuário (OWNER). Os papéis GERENTE, VENDEDOR, MECÂNICO e VIEWER só existem no seed.

### C3 — Duas fontes de verdade para o resultado financeiro — **Alto**
- `DashboardService.getMetrics` (servidor) filtra por mês, desconta comissão/impostos/deduções por venda e subtrai despesas gerais **do período**. Ele não é chamado pela interface (nenhuma referência a `/dashboard/metrics` em `src/app`).
- `relatorios/page.tsx` calcula no cliente: `grossProfit = receita − CMV` e `netResult = grossProfit − Σ despesas gerais`, usando **todas as vendas e todas as despesas gerais do histórico**, sem filtro de período, e **sem descontar comissões e impostos**.
- Resultado: o número mostrado no relatório pode diferir do que o servidor calcula para o mesmo mês, e o “Resultado líquido” da interface não é o lucro líquido real.
- Despesas gerais usam `dueDate` (competência) mas o status `PAGO/PENDENTE` é ignorado no resultado. O cliente grava `paymentStatus: "PENDENTE"` fixo (`GarageContext.addGeneralExpense`), e não há ação para marcar como paga.

### C4 — Fluxo de venda com trade-in — **Alto**
1. **Dados fictícios gravados como reais.** `sale.service.ts` cria o veículo de troca com `vin: "TROCA-<timestamp>"` (não tem 17 caracteres, quebrando a invariante do schema de veículo) e `renavam: "00000000000"`.
2. **Venda falha quando a placa já existe na garagem.** `Vehicle` tem `@@unique([garageId, plate])`. Se o cliente trouxer de volta um carro que a garagem já vendeu (ou que está no pátio), o `tx.vehicle.create` estoura `P2002`, a transação é revertida e o usuário recebe erro de banco, não de negócio. O mesmo vale para VIN.
3. **Valor de avaliação sem trava.** `agreedTradeValue` é livre. Como o valor da troca entra na receita da venda e vira custo de aquisição do carro recebido, um valor inflado **aumenta o lucro da venda A e infla o estoque da garagem**, deslocando margem de um carro para outro. Não há referência (FIPE, teto, aprovação do GERENTE).
4. **Pagamento não conciliado.** `sale.schema.ts` não valida que `cashAmount + financedAmount + tradeIn = finalSalePrice`. A interface calcula `cashAmount = preço − troca` e grava sem checagem no servidor.
5. **Campos perdidos.** A interface envia `version` do veículo de troca dentro de `notes`; `fuelType`, `transmission` e `fipeCode` não são capturados.
6. **Venda não é atômica no cliente.** `GarageContext.sellVehicle` cria o cliente (`POST /customers`) e depois a venda (`POST /sales`). Se a venda falhar, fica um cliente órfão.
7. O `vehicleId @unique` em `SaleTransaction` impede venda dupla no nível do banco (bom), mas o erro chega ao usuário como mensagem técnica.

### C5 — Regra de unicidade de placa/chassi bloqueia recompra — **Alto**
- `@@unique([garageId, plate])` e `@@unique([garageId, vin])` valem para qualquer status. Um carro vendido e recomprado (situação comum em revenda) não pode ser recadastrado; `VehicleService.createVehicle` retorna “Já existe um veículo…”.
- A regra correta é: unicidade apenas entre veículos **ativos** (não `VENDIDO`), ou um modelo de “passagem” (um veículo físico, várias passagens pelo pátio).

### C6 — Sem auditoria, sem correção, sem histórico — **Alto**
- Não existe `PATCH`/`DELETE` para despesas, vendas, clientes ou veículos. Um lançamento errado só pode ser corrigido pelo banco.
- Mudanças de status são anexadas como texto em `notes` (`updateVehicleStatus`), sem ator, data estruturada ou valor anterior.
- `mileageCurrent` nunca é atualizado após o cadastro.
- A especificação exige rastreio de `garageId` e `userId` em **todas** as mutações (NFR, `01` §4). Hoje só existe em alguns campos.
- Em sistema financeiro, o correto é **estorno** (lançamento compensatório), não edição silenciosa.

### C7 — Segurança de autenticação e superfície de API — **Alto**
- **Login sem limite de tentativas** (`auth/login/route.ts`), sem bloqueio e sem CAPTCHA.
- **Sessão não revogável**: JWT de 8h; `logout` apenas zera o cookie. Um token copiado continua válido até expirar. Não há versão de token por usuário.
- **Mensagens internas vazam**: login retorna `error.message` em erro 500; `vehicles/[id]` e outras rotas retornam `error.message` de exceções genéricas (inclusive de Prisma).
- **Segredo de exemplo fraco e nome enganoso**: `.env.example` traz `NEXTAUTH_SECRET="carz_super_secret_jwt_key_change_in_production_32chars"`, e o projeto não usa NextAuth. Sem validação de tamanho/entropia no boot.
- **Proxy FIPE público** (sem autenticação): qualquer pessoa consome a cota da API de terceiros; o cache é por processo, então não é compartilhado entre instâncias.
- **Sem `middleware.ts`**: as telas de dashboard são renderizadas antes da checagem (só falham na primeira chamada à API).
- **Seed com senha fixa `admin123`** e usuário `admin@carz.com.br`; é aceitável só em dev, mas precisa ser bloqueado fora de dev.
- **LGPD**: CPF/CNPJ, telefone e e-mail de clientes são armazenados sem finalidade declarada, retenção, política de exclusão ou registro de acesso.

### C8 — Dependências e build — **Alto**
- `npm audit`: `next` (crítica, reportada), `zod` (alta), `postcss` e `source-map-js` (altas, transitivas). Next 14 está fora de suporte da linha atual.
- Sem lint configurado de fato (`next lint` sem `.eslintrc` no repositório).

### C9 — Testes e engenharia — **Médio**
- Testes em `src/lib/*.test.ts` são scripts com `process.exit` e `console.log`, sem runner nem relatório. Só `calculations` tem `test:calc`.
- `integration.test.ts` chama a API FIPE real, depende de rede e não está em nenhum script.
- Nada testa: isolamento entre garagens, matriz de papéis por rota, transação de venda, trade-in, transições de status via API.
- Sem CI. Nada impede merge com `tsc`/build quebrado.
- `calculations.ts` altera o `Decimal` global (`Decimal.set(...)`) como efeito colateral de importação.
- `calculations.test.ts` importa `formatCurrencyBRL` sem usar.

### C10 — Documentação e fonte de verdade — **Médio**
- Dois `schema.prisma` (`prisma/` e `openspec/`) divergem apenas em comentários hoje; vão divergir em estrutura na próxima mudança.
- `openspec/README.md` cita `Part`/`PartStockMovement` que não existem; `01` diz que não há estoque de peças.
- `03-financial-rules.md` anuncia “regra de Trade-in” e “DRE mensal”, mas o arquivo termina na §3.4.
- Propostas de venda (`01`, fluxo de aprovação do GERENTE) não têm modelo nem rota.

### C11 — Pontos fortes (manter) — registrado para equilíbrio
- Isolamento por `garageId` em todas as consultas de serviço (`findFirst({ where: { id, garageId } })`).
- Dinheiro em `Decimal(12,2)` no banco e `decimal.js` no cálculo.
- Transições de status centralizadas (`vehicle-lifecycle.ts`) e bloqueio de venda direta para `VENDIDO`.
- `SaleTransaction.vehicleId @unique` + transação Prisma impedem venda dupla e trade-in órfão.
- Validação de despesa coerente (`amount ≥ peças + mão de obra`).
- Cálculos financeiros isolados e testados (15 verificações passando).

---

## 4. Proposta de melhorias para o PRD

Prioridade: **P0** = pré-requisito para piloto com dados reais; **P1** = necessário para operação completa; **P2** = escala e conveniência.

### Épico E1 — Acesso, papéis e proteção de dados (P0)

| ID | Requisito | Critério de aceite |
| :--- | :--- | :--- |
| E1.1 | Autorização por **papel × status × campo**: MECÂNICO vê apenas veículos em `PREPARACAO`, sem preço de venda, lucro ou dados de cliente; VIEWER sem edição; VENDEDOR sem custo de aquisição. | Teste de contrato para cada papel × endpoint × campo sensível; zero campo proibido em respostas. |
| E1.2 | **Gestão de membros**: convite por e-mail com token de uso único e expiração, aceite, troca de papel e remoção; OWNER não pode ser removido pelo último administrador. | Fluxo completo testado; convite expirado é rejeitado; não é possível ficar sem OWNER. |
| E1.3 | **Sessão revogável**: versão de token por usuário (`tokenVersion`) incrementada em logout global, troca de senha e desativação; logout invalida o token. | Token antigo rejeitado após logout/troca de senha. |
| E1.4 | **Rate limit e bloqueio** no login (por IP e por conta) com mensagem genérica. | N tentativas/min bloqueadas; resposta não distingue e-mail existente. |
| E1.5 | **Erros sanitizados**: mapeamento explícito de erros de domínio (400/403/404/409) e log interno para o resto; nunca devolver `error.message` de exceção desconhecida. | Nenhuma resposta 500 com texto de Prisma/stack. |
| E1.6 | **Config segura**: validar variáveis obrigatórias no boot (tamanho/entropia do segredo, `DATABASE_URL`); seed bloqueado em `NODE_ENV=production`; `.env.example` com placeholder não funcional. | Boot falha com segredo fraco; seed recusa rodar em produção. |
| E1.7 | **Middleware de sessão** para páginas de `(dashboard)`, redirecionando antes da renderização. | Acesso sem cookie válido não renderiza shell da área logada. |
| E1.8 | **Proxy FIPE autenticado e com cache compartilhado** (tabela ou Redis) e rate limit por usuário/garagem. | Chamadas não autenticadas retornam 401; uma consulta FIPE por mês/código na API externa. |
| E1.9 | **Atualizar dependências**: Next para linha suportada, zod 4 com revisão de schemas, `npm audit` sem críticas/altas em produção. | `npm audit --omit=dev` sem crítica/alta; build e testes verdes. |

### Épico E2 — Integridade financeira (P0)

| ID | Requisito | Critério de aceite |
| :--- | :--- | :--- |
| E2.1 | **Uma única fonte de verdade para DRE**: o servidor calcula; a interface apenas exibe. Remover cálculos de resultado do cliente. | Relatório e dashboard exibem o mesmo número que `GET /dashboard/metrics` para o mesmo período. |
| E2.2 | **Período explícito** em todos os relatórios (mês, trimestre, ano, intervalo), com fuso `America/Sao_Paulo` nas datas. | Teste com venda em 31/03 23:30 e 01/04 00:30 caindo nos meses corretos. |
| E2.3 | **DRE completa**: receita − CMV − comissões − impostos − outras deduções = lucro líquido por venda, somado ao período, menos despesas gerais **pagas** (regime de caixa) ou **competência**, conforme decisão de negócio (ver §5). | Fórmulas do `03-financial-rules.md` implementadas e cobertas por teste. |
| E2.4 | **Conciliação de pagamento**: `cashAmount + financedAmount + tradeInValue = finalSalePrice` validado no servidor (tolerância zero, Decimal). | Venda com soma divergente retorna 422 com detalhe. |
| E2.5 | **Venda atômica**: cliente e venda criados em uma única chamada/transação (`POST /sales` aceita dados do cliente ou `customerId`). | Falha na venda não deixa cliente órfão. |
| E2.6 | **Regra de trade-in**: avaliação com referência (FIPE × percentual configurável), teto/alerta acima da referência, aprovação do GERENTE quando fora da faixa; veículo de troca com dados reais (VIN/RENAVAM opcionais *sem* placeholder — campo nulo ou pendente). | Venda com troca acima da faixa exige aprovação registrada; nenhum VIN fictício no banco. |
| E2.7 | **Placa/chassi únicos apenas entre veículos ativos** (ou modelo de passagens). Recompra de veículo vendido cria nova passagem sem conflito. | Mesmo carro vendido e recomprado cadastra sem erro; dois ativos com a mesma placa são bloqueados. |
| E2.8 | **Erro de negócio no lugar de erro de banco**: mensagens claras para placa duplicada, venda dupla e veículo fora de `A_VENDA`. | Nenhum `P2002` chega ao usuário. |

### Épico E3 — Auditoria, correção e histórico (P0/P1)

| ID | Requisito | Prioridade | Critério de aceite |
| :--- | :--- | :--- | :--- |
| E3.1 | **Tabela `audit_log`** (ator, garagem, entidade, ação, antes/depois em JSON, IP, timestamp) gravada na mesma transação de cada mutação. | P0 | Toda mutação gera registro; registros não podem ser editados pela aplicação. |
| E3.2 | **Estorno** de despesa, venda e mudança de status como lançamento compensatório (sem `UPDATE` de valor). | P1 | Estorno de venda devolve o veículo a `A_VENDA` e mantém o histórico. |
| E3.3 | **Histórico de status** estruturado (`VehicleStatusEvent`) em vez de texto em `notes`. | P1 | Linha do tempo do veículo com data, ator e motivo. |
| E3.4 | **Quilometragem**: atualizar `mileageCurrent` com histórico de leituras. | P2 | Leitura menor que a anterior é rejeitada. |

### Épico E4 — Despesas gerais e recorrência (P1)

| ID | Requisito | Critério de aceite |
| :--- | :--- | :--- |
| E4.1 | Gerar ocorrências de recorrência (mensal/anual) a partir do modelo, sem duplicar. | Aluguel recorrente aparece em cada mês uma vez. |
| E4.2 | Marcar pagamento (data e valor) e refletir `PAGO/PENDENTE` no relatório de caixa. | Despesa paga muda o saldo de caixa na data do pagamento. |

### Épico E5 — Operação diária (P1)

| ID | Requisito | Critério de aceite |
| :--- | :--- | :--- |
| E5.1 | **Propostas de venda** com aprovação do GERENTE (modelo e rota previstos em `01`). | Proposta aprovada fica disponível para converter em venda. |
| E5.2 | **Edição de veículo e cliente** com histórico (E3.1). | Campos alterados aparecem no audit log. |
| E5.3 | **Upload de comprovantes** em armazenamento de objetos com URL assinada e tipo/tamanho validados (substitui `receiptFileUrl` livre). | Arquivo fora do tipo permitido é recusado. |
| E5.4 | **Paginação e filtros no servidor** para veículos, vendas e despesas. | Listagem com 5.000 veículos responde em tempo aceitável (meta a definir). |
| E5.5 | **Visão do mecânico** otimizada para celular (lançamento rápido de peça e serviço). | Fluxo de lançamento em até 3 toques a partir da lista. |

### Épico E6 — Qualidade e entrega (P0/P1)

| ID | Requisito | Prioridade | Critério de aceite |
| :--- | :--- | :--- | :--- |
| E6.1 | **CI** (GitHub Actions): `npm ci`, `prisma generate`, `tsc --noEmit`, lint, testes, `next build`, `npm audit --omit=dev`. | P0 | Pull request não entra com CI vermelho. |
| E6.2 | **Runner de testes** (ex.: Vitest) substituindo scripts ad hoc; `calculations` mantidos e expandidos. | P1 | `npm test` com relatório; testes atuais portados. |
| E6.3 | **Testes de integração com PostgreSQL real** (Docker no CI): isolamento entre garagens, matriz papel × endpoint, transação de venda, trade-in, concorrência de venda dupla. | P0 | Suite cobre E1.1, E2.4, E2.5, E2.7 e E2.8. |
| E6.4 | **Testes de contrato** com o OpenAPI de `openspec/05`. | P1 | Divergência entre rota e contrato quebra o CI. |
| E6.5 | **Fonte única do schema**: remover `openspec/schema.prisma` (apontar para `prisma/schema.prisma`) e alinhar documentação às decisões. | P1 | Um único arquivo de schema; docs sem referência a entidades inexistentes. |
| E6.6 | Isolar integração FIPE em teste opcional, fora do fluxo padrão. | P2 | `npm test` não depende de rede. |

### Épico E7 — Conformidade LGPD (P0)

| ID | Requisito | Critério de aceite |
| :--- | :--- | :--- |
| E7.1 | Registro de finalidade e base legal para dados de clientes (CPF/CNPJ, telefone, e-mail, endereço). | Documento de tratamento de dados publicado para a garagem. |
| E7.2 | Minimização: CPF/CNPJ mascarado na interface e fora de papéis que não precisam dele. | Mecânico e VIEWER não recebem CPF completo. |
| E7.3 | Exclusão/anonimização de cliente mediante pedido, preservando registros fiscais exigidos. | Cliente anonimizado sem quebrar DRE histórica. |
| E7.4 | Acesso a dados pessoais registrado no audit log (leitura de CPF). | Consulta de CPF gera registro. |

---

## 5. Decisões que o time precisa tomar

1. **Regime do resultado**: DRE por **competência** (data do fato) ou **caixa** (data do pagamento)? Hoje o código mistura as duas.
2. **Trade-in**: quem pode aprovar avaliação fora da faixa? Qual é a referência (FIPE × percentual × avaliação manual)? A troca deve ser tratada como compra (como está) ou como permuta com ajuste?
3. **Recompra e histórico**: um carro vendido e recomprado é o **mesmo** veículo (histórico único) ou um **novo** cadastro com vínculo? Isso define a regra de unicidade (E2.7).
4. **Peças**: o modelo oficial é “sem estoque de peças” (`01`) ou há controle de estoque (`openspec/README.md`)? A decisão remove ou mantém o épico de peças.
5. **Multi-garagem por usuário**: um usuário pode ser OWNER de mais de uma garagem com dados compartilhados? A interface já troca de garagem; a regra precisa estar escrita.
6. **Propostas de venda**: entram no MVP ou ficam para a fase 2?
7. **Comissão do vendedor**: é valor fixo, percentual sobre lucro ou sobre receita? Hoje é um campo livre por venda.
8. **Dono dos dados de cliente**: a garagem é controladora dos dados (LGPD), e o CarZ é operador? Isso define contrato e obrigações.

---

## 6. Métricas de sucesso sugeridas

- **Zero** vazamento de campos sensíveis em testes de matriz papel × endpoint (E1.1).
- **Zero** divergência entre DRE exibida e DRE calculada pelo servidor (E2.1), medida em teste de regressão.
- **100%** das vendas com conciliação de pagamento validada (E2.4).
- **100%** das mutações financeiras com registro em `audit_log` (E3.1).
- CI verde obrigatório em todo pull request; `npm audit` sem crítica/alta em produção.
- Tempo de registro de venda com troca medido em piloto (meta a definir com a garagem piloto).

---

## 7. Sequência recomendada

1. **Sprint 1 (fundação):** E6.1 (CI), E1.5 e E1.6 (erros e config), E1.9 (dependências), E6.3 (testes de isolamento e papel).
2. **Sprint 2 (acesso):** E1.1, E1.2, E1.3, E1.4, E1.7.
3. **Sprint 3 (financeiro):** E2.1, E2.2, E2.4, E2.5, E2.8, E3.1.
4. **Sprint 4 (regras de negócio):** E2.6, E2.7, E3.2, E3.3, E4.1, E4.2 — após decisões da §5.
5. **Piloto** com uma garagem, com E7 concluído antes de qualquer dado real de cliente.
6. **Fase 2:** E5 e E6.2 a E6.6; E1.8 pode ser antecipado se houver risco de cota FIPE.

---

## 8. Riscos

| Risco | Probabilidade | Impacto | Mitigação |
| :--- | :--- | :--- | :--- |
| Vazamento de dados de cliente via API de veículo | Alta (já existe) | Alto | E1.1 antes de qualquer piloto |
| Distorção de margem pelo valor de troca | Média | Alto | E2.6 com faixa e aprovação |
| Dependência da API FIPE (sem SLA, cota) | Média | Médio | Cache compartilhado (E1.8) e fallback de valor manual |
| Migração de dados de piloto com regras de placa antigas | Média | Médio | Decisão §5.3 antes da migração |
| Atrito do funcionário com a regra de recompra | Baixa | Médio | E2.7 com mensagem clara |

---

## 9. Validação ao vivo (2026-11-29)

Execução real contra uma instância local (imagem `carz-web`, Postgres 17 em container, seed de dados). Produção foi sondada apenas sem credenciais.

### 9.1 Achados novos confirmados

| ID | Achado | Evidência | Severidade |
| :--- | :--- | :--- | :--- |
| V1 | **Trade-in sem VIN falha sempre.** O VIN fictício `TROCA-<timestamp>` tem mais de 17 caracteres e `vehicles.vin` é `VARCHAR(17)`. Qualquer troca sem VIN informado retorna 400 (`value too long`). **Corrigido:** `vin` e `renavam` passam a ser opcionais (migração `20261129120000_vehicle_vin_renavam_opcionais`) e não há mais valores fictícios. | Trade-in com placa nova e sem VIN: 400 antes; 201 depois, com `vin` e `renavam` nulos. | **Bloqueante (corrigido)** |
| V2 | **Placa duplicada na troca** retorna erro bruto do Prisma (`Unique constraint failed on (garageId, plate)`) com HTTP 400. A transação faz rollback corretamente (o veículo vendido continua `A_VENDA`). | Placa já cadastrada: 400; veículo permaneceu `A_VENDA`. | Alta (UX e mensagem) |
| V3 | **Venda aceita com pagamento que não fecha.** `cashAmount 100000 + tradeIn 40000 = 140000`, preço final 148000, e a venda foi criada com HTTP 201. | Venda registrada com diferença de R$ 8.000. | Alta (C4.4 confirmado) |
| V4 | **MECÂNICO vê dados sensíveis.** Lista de veículos expõe `finalSalePrice`, `salesCommissionAmount` e `netProfit` de vendas; o detalhe do veículo vendido expõe nome, CPF e telefone do cliente. POST em vendas retorna 403 (correto). | Respostas reais do endpoint com perfil MECANICO. | **Crítica** (C1 confirmado) |
| V5 | **DRE da interface diverge do servidor.** A interface soma todo o histórico e não desconta comissões. Para o mesmo conjunto de dados: resultado na interface R$ 19.550,00 (receita − CMV − todas as despesas gerais); lucro líquido das vendas − despesas gerais, sem filtro de período, R$ 18.250,00. A diferença de R$ 1.300,00 inclui a comissão de R$ 1.000,00 registrada na venda. | Agregados no banco vs. lógica de `relatorios/page.tsx`. | Alta (C3 confirmado) |
| V6 | **Rotas inexistentes retornam 200.** Qualquer caminho de primeiro nível cai no segmento dinâmico `[garageSlug]`, que renderiza a casca da área logada. Em produção, `/rota-que-nao-existe` responde 200. | Produção, sem credenciais. | Média |
| V7 | **Telas da área logada renderizam antes da autenticação.** `/alpha-motors` responde 200 sem sessão, com o texto "Carregando…". Os dados só não aparecem porque a API retorna 401. | Produção, sem credenciais. | Média (E1.7 confirmado) |
| V8 | **Cabeçalhos de segurança ausentes** em produção: sem `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options` e `X-Content-Type-Options`. O cabeçalho `x-powered-by: Next.js` expõe a tecnologia. | `curl -D -` em produção. | Média |
| V9 | **Proxy FIPE público.** `/api/v1/fipe/marcas` responde 200 sem autenticação, com latência média de ~1 s na chamada de modelos. | Produção, sem credenciais. | Média (E1.8 confirmado) |

### 9.2 O que não foi testado

- Limite de tentativas no login: não foi testado para não gerar tentativas repetidas em produção. Continua sendo achado de análise de código (C7).
- Concorrência de venda dupla: não executada. A proteção por `vehicleId @unique` é estrutural e deve ser validada com teste de concorrência.
- Fluxos de despesa, edição e estorno: não existem, então não há o que testar.
- Autenticação em produção: não foi feita, por restrição de uso de credenciais em ambiente de produção. Os testes autenticados foram feitos localmente.

### 9.3 Status das correções (branch `claude/project-analysis-improvements-dfa508`)

| Achado | Status | Onde | Validação local |
| :--- | :--- | :--- | :--- |
| V1 trade-in sem VIN | Corrigido | `1e76585` (migração + service) | Troca sem VIN e RENAVAM: 201, campos nulos |
| V2 erro bruto do Prisma | Corrigido | `6773e17` (vendas), RBAC (veículos) | Placa duplicada na troca: 409 com mensagem de negócio |
| V3 pagamento não fecha | Corrigido | `6773e17` (schema com superRefine) | Soma 140.000 ≠ 148.000: 400 com detalhe |
| V4 MECÂNICO vê dados sensíveis | Corrigido | `e04d5e9` (`src/lib/policies/vehicle-visibility.ts`) | MECÂNICO: 1 veículo (PREPARACAO), sem `sale`; detalhe de venda: 404 |
| V5 DRE divergente | Corrigido | `e7afc72` (relatórios usam `dashboard/metrics`) | Não coberto por teste de UI |
| V6 rota inexistente retorna 200 | Corrigido | `a9c8240` (layout de servidor com 404) | Slug inexistente com sessão: 404 |
| V7 área logada sem sessão | Corrigido | `a9c8240` (redirect para /login no layout) | Sem sessão: 307 para /login |
| V8 cabeçalhos ausentes | Parcial | `2c076ea` cabeçalhos em `next.config.mjs` | Cinco cabeçalhos presentes, `x-powered-by` removido. CSP pendente |
| V9 proxy FIPE aberto | Corrigido | `require-session.ts` nas rotas FIPE | Sem sessão: 401; com sessão: 200 |

Pendências que os agentes registraram:
- **CSP** ainda não aplicada. Próximo passo: nonce via middleware ou `Content-Security-Policy-Report-Only` para medir violações antes.
- **Fuso horário** no filtro de período do `DashboardService` e na montagem de `month` na rota. Pode deslocar vendas perto da virada do mês se o servidor estiver em UTC.
- **Critério de competência ou caixa** para despesas gerais ainda é decisão de negócio.
- **`financedAmount`** não é enviado pelo frontend, então financiamento não é registrado como valor financiado.
- **Frontend** envia placa com exatamente 7 caracteres; placa com hífen é rejeitada.
- **Teste da policy de veículos** não entrou no `npm run test:calc`; roda com `npx tsx src/lib/policies/vehicle-visibility.test.ts`.
- **Produção** ainda não recebeu essas mudanças e não foi verificada depois do deploy.

### 9.4 Impacto nas prioridades

- **V1 é bloqueante** para o piloto: nenhuma venda com troca sem VIN funciona. Deve entrar como correção imediata (P0), antes do próprio épico E2.6.
- V3 reforça o E2.4 como P0.
- V4 reforça o E1.1 como P0 e sobe a severidade de C1 para crítica confirmada.

### 9.5 Status das etapas do PRD (ordem acordada)

| Item | Status | Commit | Observação |
| :--- | :--- | :--- | :--- |
| E1.9 Dependências | Feito | `8b9826b` | Next 14.2.35 → 16.4.6; zod 3 → 4; `source-map-js` ≥ 1.2.2 via override. `npm audit --omit=dev` sem vulnerabilidades. |
| E1.6 Configuração segura | Feito | `8b9826b` | `NEXTAUTH_SECRET` validado no boot (tamanho e valor de exemplo, em `src/instrumentation.ts`). Seed recusa produção sem `ALLOW_DESTRUCTIVE_SEED=yes`. |
| E1.2 Membros e convites | Feito | `ce524a8` | Convite com token de uso único (7 dias), papéis com regras de quem pode atribuir, proteção do último OWNER, auditoria. Validado no banco local. |
| E3.1 Trilha de auditoria | Feito | `a412a1f` | Tabela `audit_logs` imutável (trigger no banco). Registra criação de garagem, veículo, venda, despesas, clientes, troca de status, convites e papéis. |
| Garagens por administrador | Feito | `a412a1f` | Cadastro de N garagens; o criador é OWNER. Tela `/nova-garagem`, atalho no seletor e raiz sem dead-end. |
| E6.1 CI | Feito (não executado no GitHub) | `f671be3` | `.github/workflows/ci.yml`. Validado por leitura; roda no primeiro push. |
| E6.3 Integração com PostgreSQL | Feito parcial | `f671be3` | Isolamento entre garagens e auditoria imutável (6 casos). Falta: matriz de papéis por endpoint e concorrência de venda. |

Pendências desta etapa:
- **E1.3** sessão revogável (logout invalida o token) e **E1.4** limite de tentativas no login: não feitos.
- **E1.5** erros sanitizados: feito só em vendas, veículos e garagens.
- **E1.8** cache compartilhado da FIPE: não feito.
- **E7 LGPD**: não feito; depende de decisão jurídica.
- **Membros**: o teste HTTP ponta a ponta de convite foi feito localmente; o pacote de testes automatizados ainda cobre só as regras puras.

---

## 10. Limitações desta análise

- Não foi feita execução ponta a ponta da interface nem teste de carga.
- Não foi verificado o advisory do `next` contra a versão instalada; o alerta vem do `npm audit`.
- O banco analisado é uma instância local com dados de seed, não o banco de produção.
- Requisitos de LGPD apontados são de engenharia; a validação jurídica é necessária.
