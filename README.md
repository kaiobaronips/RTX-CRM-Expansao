# Dashboard Operacional de Expansão — Grupo RTX

Sistema de gestão operacional para controle da expansão regional do Grupo RTX, integrando CRM comercial, gestão de praças, pipeline de captação, acompanhamento de executivos e assessores, indicadores financeiros, relatórios executivos.

Este documento funciona como especificação mestre do produto. Ele deve orientar o time de produto, design, desenvolvimento, gestão operacional, expansão, financeiro e governança na construção de um dashboard corporativo robusto, escalável e orientado à execução.

---

## 1. Objetivo do Sistema

O Dashboard Operacional de Expansão deve permitir à diretoria acompanhar, em tempo real, a performance comercial e operacional da expansão regional do Grupo RTX.

O sistema deve centralizar os dados necessários para:

- Visualizar a performance consolidada da expansão.
- Acompanhar cada praça individualmente.
- Controlar o funil comercial de captação.
- Medir evolução de AUM, captação bruta e captação líquida.
- Comparar meta planejada versus realizado.
- Monitorar performance de executivos e assessores.
- Acompanhar pipeline aberto e pipeline ponderado.
- Medir cobertura de pipeline em relação à meta restante.
- Controlar riscos comerciais, operacionais, financeiros e de performance.
- Registrar decisões de governança semanal.
- Manter histórico de evolução por praça, mês, executivo, assessor e responsável.
- Gerar relatórios executivos para tomada de decisão.

---

## 2. Contexto Operacional

O Grupo RTX é uma holding multimercado que atua como ecossistema financeiro, captando capital de investidores e alocando recursos na gestão e expansão das empresas do grupo.

A expansão regional funciona por meio de praças operacionais, com executivos locais, assessores comerciais e acompanhamento centralizado pela Diretoria de Expansão.

Cada praça deve possuir metas próprias, pipeline próprio, equipe própria, indicadores próprios e visão financeira individualizada. O dashboard deve consolidar esses dados em uma visão executiva única, permitindo leitura rápida da operação como um todo e análise detalhada por cidade.

### Praça inicial

- Curitiba

### Praças futuras suportadas pela arquitetura

- Cornélio Procópio
- Arapongas
- Cascavel
- Foz do Iguaçu
- Umuarama
- Pato Branco
- Toledo
- Guarapuava
- Campo Mourão
- Francisco Beltrão

A arquitetura deve permitir inclusão futura de novas praças sem necessidade de refatoração estrutural.

---

## 3. Princípios de Produto

O sistema deve seguir os seguintes princípios:

1. **Gestão executiva primeiro**  
   A primeira camada do dashboard deve responder rapidamente: a expansão está performando, atrasada ou em risco?

2. **Operação por praça**  
   Toda informação comercial, financeira e de equipe deve ser atribuída a uma praça.

3. **Pipeline como indicador antecedente**  
   A gestão não deve olhar apenas captação realizada. O dashboard deve antecipar risco por meio de pipeline, cobertura, conversão e próximas ações.

4. **Acumulado versus meta**  
   A leitura de performance deve ser baseada em meta acumulada, e não apenas em semanas isoladas.

5. **Governança com registro**  
   Toda reunião semanal deve gerar one-pager, decisões, responsáveis e próximos passos.

6. **Escalabilidade**  
   O sistema deve permitir expansão para novas praças, novos executivos, novos assessores, novos produtos e novos conectores de CRM.

7. **Rigor visual**  
   A interface deve ser corporativa, rígida, clássica e operacional. Não deve parecer um layout genérico gerado por IA.

---

## 4. Perfis de Usuário e Permissões

### 4.1 Administrador Geral

Responsável pela configuração global do sistema.

Permissões:

- Acesso total ao sistema.
- Criar, editar e excluir praças.
- Criar, editar e excluir usuários.
- Criar, editar e excluir metas.
- Configurar permissões.
- Configurar integrações.
- Acessar logs de auditoria.

### 4.2 Diretoria de Expansão

Responsável pela visão consolidada, governança e tomada de decisão estratégica.

Permissões:

- Acessar visão consolidada.
- Acessar todas as praças.
- Visualizar indicadores comerciais, financeiros, operacionais e de risco..
- Alterar metas.
- Avaliar performance de executivos.
- Acompanhar relatórios de governança.
- Visualizar riscos críticos e planos de mitigação.

### 4.3 Executivo da Praça

Responsável pela operação comercial local.

Permissões:

- Acompanhar a praça vinculada.
- Visualizar metas, pipeline, reuniões, propostas, integralizações e carteira da praça.
- Gerenciar assessores da praça.
- Registrar evolução da base comercial.
- Visualizar sua própria performance e a performance da equipe.

---

## 5. Módulos Principais do Dashboard

O sistema deve conter os módulos descritos abaixo.

---

## 6. Módulo A — Visão Executiva Consolidada

Tela inicial do sistema. Deve oferecer leitura rápida e objetiva da expansão.

### KPI`s - Indicadores principais

- AUM total consolidado.
- Captação  do mês.
- Meta mensal consolidada com Percentual da meta em %.
- Cotistas integralizados.
- Ticket médio.
- Número de executivos ativos.
- Número de assessores ativos.

### Componentes recomendados

- Cards de KPIs no topo.
- Gráfico de evolução mensal do AUM.
- Gráfico de captação por praça.
- Ranking de praças por atingimento de meta.
- Ranking de executivos por captação.
- Ranking de assessores por captação.
- Tabela de alertas críticos.

### Regras de consolidação

A visão executiva deve puxar automaticamente os dados das páginas individuais de:

- Praças.
- CRM.
- Pipeline.
- Metas.
- Executivos.
- Assessores.
- Financeiro.
- Governança.

Nenhum número da visão geral deve ser digitado manualmente quando puder ser calculado a partir das bases operacionais.

---

## 7. Módulo B — Gestão de Praças

Cada praça deve possuir uma página própria com dados comerciais, financeiros, operacionais e de equipe.

### Regras de criacao

1. O dashboard deve ser construido sem nenhuma cidade pronta, apenas com a opcao [+ Nova Praça] no placeHolder [cidades]. Porem toda estrutura da tela operacional deve estar pronta para quando criar a cidade. 
2. Ao clicar no item [+ Nova Praça] Abre-se um pop-up para adicionar os dados caracteristicos operacionaos referentes a cidade. Esses dados irao refletir em todo sistema e no layout da tela da cidade.

### Dados informados e preenchidos para criacao da praca

| Campo | Opção |
|---|---|
| Nome da praça | Cidade ou região operacional |
| Classe da praça | Tier A, Tier B ou Tier C |
| Status operacional | Planejamento, Implantação, Ativa |
| Executivo responsável | Nome do Executivo |
| Data de início | Calendario|
| Meta de 6 meses | Campos para preenchimento da meta de cada um dos 6 meses|
| Meta de 12 meses | Campos para preenchimento da meta de cada uma dos 12 meses|
| Meta de 18 meses | Campos para preenchimento da meta de cada uma dos 18 meses |
| Meta de 24 meses | Campos para preenchimento da meta de cada uma dos 24 meses

### Informacoes, Cards & KPIs

| Campo | Descrição |
|---|---|
| Nome da praça | Cidade ou região operacional |
| Classe da praça | Tier A, Tier B ou Tier C |
| Status operacional | Planejamento, Implantação, Ativa |
| Executivo responsável | Executivo local vinculado |
| Data de início | Data oficial de ativação comercial |
| Meta mensal | Meta de captação do mês |
| AUM atual | Saldo atual da praça |
| Captação acumulada | Total captado desde o início da praça 
| Ticket médio | Valor médio integralizado por cotista |
| Concentração no executivo | Percentual do book concentrado no executivo ||
| Principais alertas | Alertas ativos da praça ||

### Visões internas da praça

Cada página de praça deve conter:

- Resumo executivo da praça.
- Metas e realizado
- Pipeline.
- Equipe local.
- Cotistas ativos.
- alertas.
- Histórico de governança.
- Pendências abertas.

---

## 8. Módulo C — CRM de Leads e Cotistas

O CRM deve ser a base operacional de relacionamento comercial.

O sistema deve permitir cadastro interno de leads e também integração com CRMs externos, como HubSpot, Pipedrive, RD Station, Exclusiva CRM, Salesforce ou outros sistemas utilizados pela empresa.

### Requisito de integração

O dashboard deve possuir conectores via API ou MCP para consumir dados de CRMs externos. A integração deve puxar informações comerciais para o dashboard, mantendo a visão operacional centralizada.

O sistema deve suportar:

- Importação automática de leads.
- Sincronização de status do funil.
- Sincronização de reuniões.
- Sincronização de propostas.
- Sincronização de responsáveis.
- Sincronização de próximas ações.
- Atualização periódica dos dados.
- Registro de data/hora da última sincronização.
- Tratamento de duplicidade.
- Log de erro de integração.

### Campos obrigatórios do lead

| Campo | Descrição |
|---|---|
| ID do lead | Identificador único |
| Nome completo | Nome do prospect ou cotista |
| Tipo de pessoa | Física ou Jurídica |
| CPF/CNPJ | Documento do lead |
| Cidade | Cidade do lead |
| Estado | Estado do lead |
| Praça responsável | Praça vinculada |
| Origem do lead | Origem comercial |
| Canal de entrada | Indicação, evento, tráfego, base, outbound, rede local etc. |
| Perfil do lead | Empresário, Médico, Advogado, Produtor Rural, Executivo, Investidor ou Outro |
| Capacidade financeira estimada | Faixa de capacidade de aporte |
| Ticket potencial | Valor estimado de aporte |
| Interesse declarado | Grau de interesse identificado |
| Produto/plano de interesse | Produto indicado ao lead |
| Responsável comercial | Usuário responsável |
| Assessor vinculado | Assessor atribuído |
| Executivo vinculado | Executivo responsável pela praça |
| Etapa do funil | Etapa comercial atual |
| Status do lead | Status operacional |
| Temperatura | Frio, Morno ou Quente |
| Data de criação | Data de entrada no CRM |
| Data do primeiro contato | Data do contato inicial |
| Data da última interação | Última movimentação |
| Próxima ação | Próxima atividade prevista |
| Data da próxima ação | Data da próxima atividade |
| Observações comerciais | Anotações de relacionamento |
| Observações de compliance | Alertas ou restrições de discurso |
| Documentação recebida | Sim/Não |
| Contrato enviado | Sim/Não |
| Contrato assinado | Sim/Não |
| Data de integralização | Data do aporte |
| Valor integralizado | Valor efetivamente aportado |
| Status do cotista | Prospect, Em negociação, Contratado, Integralizado, Ativo, Resgatado ou Inativo |

### Status recomendados

- Novo.
- Em qualificação.
- Qualificado.
- Reunião agendada.
- Reunião realizada.
- Proposta enviada.
- Em negociação.
- Contrato enviado.
- Contrato assinado.
- Integralizado.
- Ativo.
- Perdido.
- Inativo.
- Resgatado.

---

## 9. Módulo D — Pipeline e Forecast

A tela de Pipeline e Forecast deve consolidar as oportunidades comerciais puxadas do CRM integrado e dos registros internos do dashboard.

### Indicadores obrigatórios
.
- Pipeline por praça.
- Pipeline por executivo.
- Pipeline por assessor.
- Pipeline por etapa.
- Pipeline ponderado.
- Meta restante do mês.
- Cobertura de pipeline..
- Forecast de fechamento.
- Valor provável de integralização.
- Data provável de fechamento.
- Probabilidade de fechamento.
- Semáforo de pipeline.

### Probabilidade por etapa

| Etapa | Probabilidade padrão |
|---|---:|
| Lead gerado | 5% |
| Lead qualificado | 15% |
| Reunião realizada | 30% |
| Proposta apresentada | 60% |
| Cotista integralizado | 100% |

As probabilidades devem ser editáveis pelo Administrador Geral ou pela Diretoria de Expansão.

### Fórmulas

```text
pipeline_ponderado = valor_potencial × probabilidade_da_etapa

meta_restante = meta_mensal - realizado_acumulado

cobertura_pipeline = pipeline_aberto / meta_restante

forecast_fechamento = soma(pipeline_ponderado)
```

### Regras de alerta

- Se cobertura de pipeline < 2x: status Vermelho.
- Se cobertura de pipeline >= 2x e < 3x: status Amarelo.
- Se cobertura de pipeline >= 3x: status Verde.

---

## 11. Módulo F — Metas e Ritmo Comercial

O sistema deve acompanhar metas por múltiplas dimensões.

### Dimensões

- Praça.
- Executivo.
- Assessor.
- Mês.
- Trimestre.
- Semestre.
- Ano.

### Campos obrigatórios

| Campo | Descrição |
|---|---|
| Meta mensal | Valor planejado para o mês |
| Meta acumulada esperada | Meta proporcional esperada até a data atual |
| Realizado acumulado | Total efetivamente realizado |
| Gap para meta | Diferença entre meta e realizado |
| Percentual de atingimento | Realizado dividido pela meta |
| Meta restante | Valor restante para bater a meta |

---

## 12. Módulo G — Gestão 

## Executivos

O módulo de executivos deve controlar cadastro, metas, carteira, performance e alertas de concentração.

### Campos obrigatórios

| Campo | Descrição |
|---|---|
| Nome do executivo | Nome completo |
| Praça vinculada | Praça sob responsabilidade |
| Status | Em contratação, Ativo, Em atenção, Substituição ou Desligado |
| Data de início | Data de início na operação |
| Meta mensal | Meta mensal de captação |
| Carteira própria | Book próprio do executivo |
| Percentual de concentração |  carteira total da praça |
| Captação própria | Captação feita diretamente pelo executivo |
| Assessores vinculados | Número de assessores sob gestão |
| Fee de gestão | Percentual de gestão aplicado |
| Comissão sobre carteira | Comissão recorrente |
| Bônus aplicável | Valor condicional por performance |
| Status de performance | Verde, Amarelo ou Vermelho |

### Regras de performance

- Se atingir 100% ou mais da meta, aplicar fee de gestão integral de 0,2% sobre a gestão da praça.
- Se ficar abaixo de 100% da meta, aplicar fee reduzido de 0,1% sobre a gestão da praça.
- Se o executivo concentrar mais de 60% do book por 2 meses consecutivos, gerar alerta automático de recrutamento de assessor adicional.
- Se o executivo permanecer em status Vermelho por ciclos recorrentes, o sistema deve registrar necessidade de avaliação pela Diretoria de Expansão.

## Assessores

O módulo de assessores deve controlar produtividade, carteira, metas 

| Campo | Descrição |
|---|---|
| Nome do assessor | Nome completo |
| Praça | Praça vinculada |
| Executivo responsável | Executivo gestor |
| Status | Ativo, Em atenção ou Desligado |
| Data de entrada | Data de início |
| Carteira própria | Book do assessor |
| Captação do mês | Valor captado no mês |
| Captação acumulada | Valor acumulado |
| Meta mensal | Meta mensal individual |
| Percentual de atingimento | Realizado / meta |
| Comissão aplicável | 0,65% ou 0,80% |
| Integralizações | Cotistas integralizados |
| Ticket médio | Valor médio por cotista |

### Regras de comissão

| Situação | Comissão |
|---|---:|
| Abaixo da meta mensal | 0,65% |
| Igual ou acima da meta mensal | 0,80% |

### Alertas de performance

- Assessor abaixo da meta mensal.
- Assessor sem integralização no mês.
- Assessor com baixa conversão.
- Assessor com carteira sem evolução.

---

## 19. Módulo N — Relatórios e Exportações

O sistema deve permitir exportações em:

- PDF.
- Excel.
- CSV.

### Relatórios obrigatórios

- Relatório executivo consolidado.
- Relatório por praça.
- Relatório de pipeline.
- Relatório de captação.
- Relatório de cotistas.
- Relatório de comissões.
- Relatório de performance de executivos.
- Relatório de performance de assessores.

### Filtros obrigatórios

- Período.
- Praça.
- Executivo.
- Assessor.
- Status.

---

## 20. Indicadores-Chave

### 20.1 KPIs Comerciais

- Cotistas integralizados.
- Ticket médio.
- Ciclo médio de venda.
- Origem dos clientes.
- Taxa de perda (churn).

### 20.2 KPIs Financeiros

- AUM por praça.
- AUM consolidado.
- Captação bruta.
- Captação líquida.

### 20.3 KPIs Operacionais

- Cobertura de pipeline.
- Meta versus realizado.

### 20.4 KPIs de Equipe

- Captação por executivo.
- Captação por assessor.
- Carteira própria.
- Carteira da equipe.
- Concentração no executivo.
- Assessores abaixo da meta.
- Turnover.

---

## 21. Regras de Semáforo

O semáforo deve ser calculado automaticamente para praças, executivos, assessores e visão consolidada.

### Verde

Status Verde quando:

- Atingimento igual ou superior a 95% da meta acumulada.
- Pipeline igual ou superior a 3x a meta restante.

### Amarelo

Status Amarelo quando:

- Atingimento entre 80% e 94% da meta acumulada.
- Pipeline entre 2x e 3x a meta restante.
- Dois ciclos consecutivos abaixo da meta semanal.

### Vermelho

Status Vermelho quando:

- Atingimento abaixo de 80%.
- Pipeline inferior a 2x a meta restante.
- Conversão crítica abaixo do mínimo.

---

## 22. Estrutura Recomendada de Banco de Dados

A estrutura abaixo é recomendada para desenvolvimento relacional. Pode ser adaptada para arquitetura híbrida, desde que preserve integridade, rastreabilidade e relacionamentos.

### 22.1 users

Usuários do sistema.

Campos principais:

- id
- name
- email
- password_hash
- role_id
- status
- created_at
- updated_at

Relacionamentos:

- users.role_id → roles.id
- users pode estar vinculado a executives ou advisors.

### 22.2 roles

Perfis de acesso.

Campos principais:

- id
- name
- description
- created_at
- updated_at

Relacionamentos:

- roles possui várias permissions.
- roles possui vários users.

### 22.3 permissions

Permissões por perfil.

Campos principais:

- id
- role_id
- resource
- action
- allowed
- created_at
- updated_at

Relacionamentos:

- permissions.role_id → roles.id

### 22.4 branches

Praças operacionais.

Campos principais:

- id
- name
- state
- tier
- status
- start_date
- monthly_goal
- goal_6m
- goal_12m
- goal_18m
- goal_24m
- executive_id
- created_at
- updated_at

Relacionamentos:

- branches possui executives.
- branches possui advisors.
- branches possui leads.
- branches possui investors.
- branches possui goals.
- branches possui financial_results.

### 22.5 executives

Executivos de praça.

Campos principais:

- id
- user_id
- branch_id
- name
- status
- start_date
- monthly_goal
- own_book
- total_branch_book
- concentration_percentage
- management_fee_rate
- commission_rate
- performance_status
- created_at
- updated_at

Relacionamentos:

- executives.user_id → users.id
- executives.branch_id → branches.id
- executives possui advisors.
- executives possui leads.
- executives possui opportunities.

### 22.6 advisors

Assessores comerciais.

Campos principais:

- id
- user_id
- branch_id
- executive_id
- name
- status
- onboarding_start_date
- onboarding_completed_at
- own_book
- monthly_goal
- commission_rate
- performance_status
- created_at
- updated_at

Relacionamentos:

- advisors.user_id → users.id
- advisors.branch_id → branches.id
- advisors.executive_id → executives.id
- advisors possui leads.
- advisors possui opportunities.

### 22.7 leads

Leads e prospects.

Campos principais:

- id
- external_crm_id
- full_name
- person_type
- document_number
- city
- state
- branch_id
- origin
- channel
- profile
- estimated_capacity
- potential_ticket
- declared_interest
- product_id
- commercial_owner_id
- advisor_id
- executive_id
- funnel_stage
- lead_status
- temperature
- created_at
- first_contact_at
- last_interaction_at
- next_action
- next_action_date
- commercial_notes
- compliance_notes

Relacionamentos:

- leads.branch_id → branches.id
- leads.product_id → products.id
- leads.advisor_id → advisors.id
- leads.executive_id → executives.id

### 22.8 opportunities

Oportunidades comerciais.

Campos principais:

- id
- lead_id
- branch_id
- executive_id
- advisor_id
- stage
- potential_value
- weighted_value
- probability
- expected_close_date
- status
- lost_reason
- created_at
- updated_at

Relacionamentos:

- opportunities.lead_id → leads.id
- opportunities.branch_id → branches.id
- opportunities.executive_id → executives.id
- opportunities.advisor_id → advisors.id

### 22.9 investors

Cotistas.

Campos principais:

- id
- lead_id
- branch_id
- responsible_user_id
- product_id
- full_name
- document_number
- entry_date
- invested_amount
- current_balance
- status
- next_action
- next_action_date
- notes
- created_at
- updated_at

Relacionamentos:

- investors.lead_id → leads.id
- investors.branch_id → branches.id
- investors.product_id → products.id

### 22.12 goals

Metas.

Campos principais:

- id
- branch_id
- executive_id
- advisor_id
- period_type
- period_start
- period_end
- target_amount
- realized_amount
- status
- created_at
- updated_at

Relacionamentos:

- goals.branch_id → branches.id
- goals.executive_id → executives.id
- goals.advisor_id → advisors.id

### 22.13 weekly_reports

One-pagers semanais.

Campos principais:

- id
- branch_id
- executive_id
- week_start
- week_end
- monthly_goal
- realized_amount
- achievement_percentage
- open_pipeline
- weighted_pipeline
- pipeline_coverage
- qualified_leads
- meetings_done
- contributions_done
- traffic_light_status
- notes
- created_at
- updated_at

Relacionamentos:

- weekly_reports.branch_id → branches.id
- weekly_reports.executive_id → executives.id

### 22.14 activities

Atividades comerciais.

Campos principais:

- id
- lead_id
- opportunity_id
- user_id
- activity_type
- description
- due_date
- completed_at
- status
- created_at
- updated_at

Relacionamentos:

- activities.lead_id → leads.id
- activities.opportunity_id → opportunities.id
- activities.user_id → users.id

### 22.15 meetings

Reuniões comerciais.

Campos principais:

- id
- lead_id
- opportunity_id
- user_id
- scheduled_at
- completed_at
- status
- notes
- created_at
- updated_at

Relacionamentos:

- meetings.lead_id → leads.id
- meetings.opportunity_id → opportunities.id
- meetings.user_id → users.id

### 22.16 proposals

Propostas apresentadas.

Campos principais:

- id
- opportunity_id
- lead_id
- product_id
- proposed_amount
- status
- sent_at
- accepted_at
- rejected_at
- created_at
- updated_at

Relacionamentos:

- proposals.opportunity_id → opportunities.id
- proposals.lead_id → leads.id
- proposals.product_id → products.id

### 22.17 capital_contributions

Integralizações.

Campos principais:

- id
- investor_id
- branch_id
- product_id
- amount
- contribution_date
- status
- created_at
- updated_at

Relacionamentos:

- capital_contributions.investor_id → investors.id
- capital_contributions.branch_id → branches.id
- capital_contributions.product_id → products.id

### 22.18 commissions

Comissões.

Campos principais:

- id
- user_id
- branch_id
- advisor_id
- executive_id
- base_amount
- commission_rate
- commission_amount
- period_start
- period_end
- status
- created_at
- updated_at

Relacionamentos:

- commissions.user_id → users.id
- commissions.branch_id → branches.id
- commissions.advisor_id → advisors.id
- commissions.executive_id → executives.id


### 22.23 audit_logs

Registro de auditoria.

Campos principais:

- id
- user_id
- resource
- resource_id
- action
- old_value
- new_value
- ip_address
- created_at

Relacionamentos:

- audit_logs.user_id → users.id

---

## 23. Interface UI/UX

- A interface deve ser profissional, limpa, executiva e adequada para uso corporativo.
- O dashboard não deve parecer genérico, lúdico ou excessivamente moderno. 
- A linguagem visual deve ser clássica, rígida, institucional e compatível com sistemas corporativos de gestão.
- Utilize os arquivos abaixo que estao na pasta [/Users/kaiobp/Documents/RTX-CRM-Expansao] para criar a UI.UX


### Direção visual

- Layout corporativo.
- Grid rígido.
- Hierarquia clara.
- Sidebar em tom escuro [grafite/chumbo]
- Pouco uso de elementos decorativos.
- Não usar emojis
- Sem badges excessivamente coloridos.
- Sem componentes arredondados de aparência informal.
- Sem sombras exageradas.
- Sem gradientes não autorizados.
- Uso consistente de tabelas, cards, filtros e gráficos.
- Aparência de sistema operacional sério, não de landing page.
- background do dashboard com algum efeito (bolinhas/quadrados/)

### Fonte de verdade visual

O desenvolvimento visual deve seguir os arquivos abaixo como fonte de verdade:

```text
/docs/design-system.md
/docs/dashboard-spec.md
/src/styles/tokens.css
```

Considerar os arquivos locais de referência do projeto:

```text
/Users/kaiobp/Documents/RTX-CRM-Expansao/design-system.md
/Users/kaiobp/Documents/RTX-CRM-Expansao/docs
/Users/kaiobp/Documents/RTX-CRM-Expansao/src

```

### Importação de estilos

O arquivo global de estilos deve importar Tailwind e os tokens do projeto:

```css
@import "tailwindcss";
@import "../styles/tokens.css";
```

### Regra de design

Construir o dashboard usando os arquivos de design como fonte de verdade visual.

Não inventar:

- Cores.
- Fontes.
- Espaçamentos.
- Bordas.
- Radius.
- Sombras.
- Tokens.
- Estilos de botão.
- Estilos de card.
- Estilos de tabela.
- Estilos de formulário.

Tudo deve respeitar os tokens definidos no projeto.

---

## 24. Telas Obrigatórias

O sistema deve conter as seguintes telas:

1. Login.
2. Visão Geral [Dashboard]
3. Cidades -> [+ Nova Praça] = Inclusao de nova pracas com o layout padrão
4. CRM
5. Pipeline
6. Leads.
7. Executivos.
8. Assessores.
9.  Relatórios.
10. Configurações.

---

## 25. Automações

O sistema deve prever automações operacionais para reduzir retrabalho e garantir consistência dos dados.

### Automações obrigatórias

- Conexão automática dos dados entre visão geral e abas individuais.
- Atualização automática dos cálculos quando dados forem alterados.
- Alerta quando pipeline ficar abaixo de 3x a meta restante.
- Alerta quando praça entrar em status Amarelo ou Vermelho.
- Alerta quando assessor não atingir meta.
- Geração automática do one-pager semanal.
- Envio de resumo semanal para diretoria.
- Atualização automática de forecast.
- Registro de logs de integração com CRM externo.
- Detecção de duplicidade de leads.
- Atualização de status de oportunidade conforme mudança no funil.

---

## 26. Integrações

O dashboard deve suportar integração com sistemas externos de CRM e ferramentas operacionais.

### CRMs previstos

- HubSpot.
- Pipedrive.
- RD Station.
- Salesforce.
- Execlusive CRM
- Outros CRMs via API ou MCP.

### Requisitos técnicos de integração

- Autenticação segura.
- Mapeamento de campos.
- Sincronização periódica.
- Sincronização manual sob demanda.
- Logs de erro.
- Tratamento de duplicidade.
- Registro da origem do dado.
- Campo `external_crm_id` para rastrear registros externos.
- Campo `last_synced_at` para data/hora da última sincronização.

### Diretriz de integração

O CRM externo pode ser a origem primária de leads, mas o dashboard deve ser a origem executiva da verdade para gestão da expansão, metas, performance, governança e leitura consolidada.

---

## 27. Critérios de Aceite

O sistema será considerado pronto quando cumprir os critérios abaixo.

### Funcionalidades

- Todas as praças podem ser cadastradas e acompanhadas.
- Leads podem ser criados, importados e atualizados.
- O funil comercial funciona de ponta a ponta.
- O pipeline aberto e ponderado são calculados automaticamente.
- A cobertura de pipeline é calculada por praça, executivo e assessor.
- Metas são acompanhadas por período e responsável.
- AUM, captação e resultado por praça são visualizados em tempo real.
- Executivos possuem painel próprio de performance.
- Assessores possuem painel próprio de produtividade.
- Relatórios podem ser exportados em PDF, Excel e CSV.
- O sistema está preparado para inclusão de novas praças.

### Integrações

- Conector com CRM externo implementado ou preparado.
- Campos externos mapeados para campos internos.
- Dados importados com rastreabilidade.
- Logs de sincronização disponíveis.
- Duplicidades tratadas.

### UI/UX

- Design alinhado aos arquivos de tokens.
- Layout corporativo e rígido.
- Componentes consistentes.
- Tabelas legíveis.
- Filtros funcionais.
- Responsividade mínima para desktop e tablet.
- Ausência de elementos visuais genéricos ou excessivamente informais.

---

## 28. Backlog Inicial Recomendado

### Sprint 1 — Fundação

- Criar estrutura do projeto.
- Configurar autenticação.
- Criar banco de dados.
- Criar modelos principais.
- Configurar tema visual com tokens.
- Criar layout base.
- Criar navegação lateral.
- Criar tela de login.

### Sprint 2 — Cadastros Operacionais

- Criar cadastro de praças.
- Criar cadastro de executivos.
- Criar cadastro de assessores.
- Criar cadastro de produtos.
- Criar permissões por perfil.
- Criar logs de auditoria.

### Sprint 3 — CRM e Funil

- Criar cadastro de leads.
- Criar etapas do funil.
- Criar oportunidades.
- Criar kanban 

### Sprint 4 — Pipeline e Metas

- Criar pipeline aberto.
- Criar pipeline ponderado.
- Criar cálculo de cobertura.
- Criar metas por praça.
- Criar metas por executivo.
- Criar metas por assessor.

### Sprint 6 — Relatórios

- Criar one-pager semanal.
- Criar relatórios.
- Criar exportações.
- Criar automações e alertas.

### Sprint 7 — Integrações

- Criar conector com CRM externo.
- Criar mapeamento de campos.
- Criar sincronização.
- Criar logs de integração.
- Criar tratamento de duplicidade.
- Criar monitoramento de falhas.

---

## 29. Convenções de Desenvolvimento

### Nomenclatura

- Usar nomes de tabelas em inglês no banco de dados.
- Usar nomes de campos em snake_case.
- Usar componentes em PascalCase.
- Usar funções em camelCase.
- Usar rotas claras e sem ambiguidade.

### Exemplos de rotas

```text
/login
/dashboard
/branches
/branches/:id
/crm
/funnel
/pipeline
/leads
/executives
/advisors
/financial
/governance
/risks
/tasks
/reports
/settings
```

### Regras de código

- Separar lógica de negócio da camada visual.
- Centralizar fórmulas em serviços ou helpers.
- Não duplicar regra de semáforo em múltiplos componentes.
- Não hardcodar cores, fontes ou espaçamentos.
- Não hardcodar metas ou taxas.
- Usar variáveis configuráveis para regras comerciais.
- Registrar alterações relevantes em audit_logs.

---

## 30. Resultado Esperado

O resultado final deve ser um Dashboard Operacional de Expansão completo, profissional e escalável.

O sistema deve funcionar como central de comando da expansão regional do Grupo RTX, permitindo que a diretoria acompanhe:

- O que está performando.
- O que está atrasado.
- Onde há risco.
- Qual praça exige intervenção.
- Qual executivo ou assessor precisa de atenção.
- Qual pipeline sustenta a meta.

O produto final deve ser adequado para uso corporativo, com padrão visual institucional, dados integrados, governança clara e foco em execução.
