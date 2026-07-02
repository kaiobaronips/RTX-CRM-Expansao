# Close CRM SaaS UI — Design System

Fonte visual: arquivo Figma `Close - Sales CRM SaaS UI (Community)` (`hXiQ7QVZMU9NzGYH1VDHG8`). Este documento converte o design observado nas telas `Close - Activity - Overview`, `Close - Contacts`, `Close - Opportunity Pipeline`, `Close - New Workflow`, `Close - Integrations` e `Close - Onboarding` em regras técnicas para implementação em dashboard com Next.js, React, TypeScript, Tailwind CSS 4 e Radix UI.

Este design system é mais adequado para dashboard do que o arquivo Attio anterior, porque já contém telas reais de CRM/SaaS: navegação lateral, busca global, cabeçalhos de página, filtros, cards de métricas, tabelas, kanban de oportunidades, menus flutuantes, badges e fluxos de workflow.

## 1. Princípio visual

A interface segue um padrão SaaS operacional, denso e funcional. A estética é minimalista, com alto contraste entre sidebar escura e área de trabalho clara. O objetivo não é criar uma landing page premium, mas sim uma aplicação de CRM eficiente, com hierarquia clara, muitos dados em tela e baixa ornamentação visual.

A interface deve parecer um produto B2B maduro: limpa, objetiva, com bordas finas, tipografia compacta, cards discretos e ações visíveis apenas quando necessário. Evite gradientes, glassmorphism, sombras pesadas, cores saturadas sem função e componentes grandes demais.

## 2. Paleta de cores

### Superfícies claras

Use `#F9F9F9` como fundo principal da aplicação. É o fundo observado no conteúdo das telas Activity Overview, Contacts e Opportunity Pipeline.

Use `#FFFFFF` para topbar, page header, cards, tabela, dropdowns e botões.

Use `#F1F1F1` para campos de busca, linhas de tabela suaves e superfícies de controle.

Use `#F2F2F2` para separadores de seções no cabeçalho.

Use `#E5F3FF` para cabeçalhos de pipeline/kanban ou áreas selecionadas com fundo azul suave.

### Sidebar escura

Use `#191919` para o fundo principal da navegação lateral.

Use `#000000` para o bloco superior da sidebar, onde fica o usuário/conta.

Use `#2E2E2E` para item ativo da sidebar.

Use `#474747` para divisórias internas da sidebar.

Use `#C6C6C6` para itens principais inativos da sidebar.

Use `#919191` para submenus, footer da sidebar e textos secundários.

Use `#FFFFFF` para item ativo ou textos principais sobre fundo escuro.

### Texto

Use `#2E2E2E` para títulos, labels principais, cabeçalhos de tabela e ações importantes.

Use `#5E5E5E` para textos secundários, descrições, labels de cards e valores auxiliares.

Use `#767676` para placeholders e itens de menu menos destacados.

Use `#9095A1` para metadados suaves, como contagem de registros e links secundários.

### Acentos

Use `#3780B7` como cor primária de dados, links, nomes clicáveis e valores de métricas.

Use `#FBCC09` para badges de pipeline, como `CONTRACT SENT`.

Use verde apenas para status positivo pontual. Use vermelho apenas para ações destrutivas, como delete.

## 3. Tipografia

A família tipográfica é `Inter`.

A interface usa poucos tamanhos e muitos pesos. Não invente uma escala extensa.

### Escala principal

| Uso | Tamanho | Peso | Cor | Observação |
|---|---:|---:|---|---|
| Título de página | 24px | 700 | `#2E2E2E` | Ex.: Activity Overview, Contacts |
| Título de card lateral | 20px | 700 | `#2E2E2E` | Ex.: Leaderboard |
| Valor de métrica | 24px | 700 | `#3780B7` | Ex.: 2, 0, 3, $0 |
| Texto padrão | 14px | 400/500 | `#2E2E2E` | Usado em filtros, tabela e menus |
| Label de card | 14px | 600 | `#2E2E2E` | Ex.: Created Leads |
| Texto secundário | 12px | 500 | `#5E5E5E` | Subnote em uppercase |
| Label uppercase | 12px | 600 | `#5E5E5E` | Pipeline/header/metadata |
| Conta sidebar | 14px | 500 | `#E2E2E2` | Nome do usuário |
| Empresa sidebar | 12px | 400 | `#FFFFFF` | Ex.: saas |

### Regras tipográficas

Títulos de página usam 24px, peso 700, sem letter-spacing especial.

A maioria dos textos de UI usa 14px. Use 16px apenas quando houver real necessidade em conteúdo principal; a tela original é compacta.

Metadados e sublabels usam 12px, frequentemente uppercase, com letter-spacing entre `0.24px` e `0.48px`.

Links de entidade, como nome de contato, lead ou oportunidade, usam `#3780B7` com peso 500 ou 600.

## 4. Layout

### Estrutura desktop expandida

A largura de referência do Figma é 1440px.

A sidebar expandida tem 256px.

O conteúdo principal ocupa 1184px.

A topbar tem 58px de altura aproximada.

O cabeçalho de página usa aproximadamente 88px a 89px.

A linha de filtros usa 32px.

A área de dados começa imediatamente após o cabeçalho e filtros, sem respiro excessivo.

### Estrutura desktop colapsada

A sidebar colapsada tem 68px.

O conteúdo principal ocupa 1372px.

Esse modo aparece na tela Opportunity Pipeline e New Workflow. Use o modo colapsado quando o dashboard precisar de mais área horizontal, como kanban, builder de workflow ou tabelas amplas.

### Densidade visual

O sistema é denso. Não use espaçamentos de landing page. Os blocos devem ficar próximos e alinhados.

Os espaçamentos mais recorrentes são 4px, 8px, 12px, 16px, 18px, 20px, 24px, 28px e 32px.

Cards de métricas usam largura de 178px, altura de 160px, padding de 20px vertical e 16px horizontal.

A tabela usa linhas de 34px, cabeçalho de 34px e divisórias muito claras.

## 5. Sidebar

A sidebar é um componente central do design.

### Sidebar expandida

Largura: 256px.

Fundo: `#191919`.

Topo de conta: 57px de altura, fundo preto, padding lateral de 16px/26px.

Avatar: 34px, circular.

Itens principais: altura 34px, padding horizontal 12px, gap 8px, ícone 20px, texto 14px medium.

Item ativo: fundo `#2E2E2E`, border-radius 999px, texto branco.

Submenus: altura 24px, texto 12px ou 14px, cor `#919191`; item ativo pode usar branco.

Divisórias internas: `#474747`.

### Sidebar colapsada

Largura: 68px.

Ícones centralizados.

Item ativo: cápsula escura de 44px x 34px ou similar.

Use sidebar colapsada para telas de pipeline, workflow builder e telas com canvas amplo.

## 6. Topbar

A topbar contém busca global à esquerda e ações de comunicação/ajuda à direita.

Altura da área: 58px.

Fundo: branco.

Borda inferior: `1px solid #E2E2E2`.

Searchbox padrão: 534px de largura, 42px de altura, radius 8px.

Na tela Activity/Contacts, o searchbox usa fundo `#F1F1F1` sem borda visível.

Na tela Pipeline, o searchbox pode usar fundo branco com borda `#E2E2E2`, principalmente quando há dropdown aberto.

Placeholder: 14px regular, `#767676`.

Ícones: 20px.

## 7. Page header

O page header fica abaixo da topbar e acima dos filtros/dados.

Fundo: branco.

Borda superior e inferior: `#F2F2F2`.

Padding horizontal: 20px a 24px.

Título: 24px bold, `#2E2E2E`.

Títulos com dropdown usam ícone de seta 24px ao lado.

Ações à direita usam botões pill, ícones ou grupos separados por divider vertical.

## 8. Filtros e actions row

Altura aproximada: 32px.

Ícones: 20px.

Texto: 14px medium, `#2E2E2E`.

Use `letter-spacing: 0.28px` em filtros com dropdown.

Dividers verticais usam `#E2E2E2` ou `#F1F1F1`.

Filtros devem parecer controles leves, não botões pesados.

## 9. Botões

### Botão secundário padrão

Altura: 32px.

Fundo: branco.

Borda: `#E2E2E2`.

Radius: 999px.

Sombra: `0 4px 2px rgba(226,226,226,0.2)`.

Texto: 14px medium, `#2E2E2E`.

### Botão de ícone

Altura/largura: 32px.

Fundo: branco.

Borda: `#E2E2E2`.

Radius: 999px.

Ícone: 20px.

### Botão primário

O arquivo Figma usa poucos botões primários explícitos. Quando necessário, use `#3780B7` com texto branco, mantendo altura 32px e radius 999px.

Não use botões grandes de 44px ou 48px dentro do dashboard, salvo onboarding.

## 10. Cards

### Metric card

Usado na tela Activity Overview.

Dimensão: 178px x 160px.

Fundo: branco.

Borda: `1px solid #E2E2E2`.

Radius: 4px.

Padding: 20px 16px.

Valor: 24px bold, `#3780B7`.

Label: 14px semibold, `#2E2E2E`.

Subnote: 12px medium uppercase, `#5E5E5E`.

### Leaderboard card

Largura: 328px.

Fundo: branco.

Borda: `#E2E2E2`.

Radius: 4px.

Padding: 20px 24px.

Título: 20px bold.

Área de placeholder pode ter ilustração ou estado vazio.

### Opportunity card

Usado no pipeline.

Largura: 336px.

Fundo: branco.

Borda: `#E2E2E2`.

Radius: 8px.

Sombra: `0 4px 4px rgba(0,0,0,0.04)`.

Padding vertical: 16px.

Título do lead: 14px semibold, `#3780B7`.

Divider interno: `#E2E2E2`.

Avatar: 34px.

Valor: 14px semibold, `#2E2E2E`.

Probabilidade/data: 14px medium, `#5E5E5E`.

## 11. Tabelas

A tabela Contacts é uma referência direta para telas de listagem.

Fundo geral: branco.

Header: `#F9F9F9`.

Altura de header: 34px.

Altura de linha: 34px.

Bordas horizontais: `#F1F1F1`.

Bordas verticais: `#F1F1F1`.

Header text: 14px bold, `#2E2E2E`.

Cell text: 14px medium, `#2E2E2E`.

Links de entidade: 14px medium, `#3780B7`.

Colunas estreitas de ação/ícone devem ter 42px de largura.

Coluna principal `Name` no Figma: aproximadamente 411px.

Coluna `Title`: aproximadamente 347px.

Coluna `Lead`: flexível, aproximadamente 342px.

## 12. Dropdowns e menus

Dropdowns usam fundo branco, borda `#E2E2E2`, radius 8px e sombra `0 4px 8px rgba(0,0,0,0.12)`.

Itens internos usam altura de 20px a 36px, dependendo do menu.

Menus contextuais pequenos, como `more menu`, usam padding vertical de 10px, gap de 10px e itens com ícone 20px + texto 14px.

Dropdown de busca grande pode ter largura de 536px e itens de 36px.

Use Radix Select para selects e filtros. Como o stack informado não lista Radix Dropdown Menu, não adicione nova dependência sem autorização. Para menus de ações, implemente um componente local simples ou use Dialog/Select conforme o caso.

## 13. Badges

Badges de pipeline usam fundo `#FBCC09`, texto `#2E2E2E`, uppercase, 12px semibold, radius 16px/999px e altura aproximada de 22px.

Use badges apenas para status de pipeline, fases e estados curtos. Não use para navegação.

## 14. Ícones

O design usa estilo Tabler Icons e Remix Icons.

Tamanhos principais:

- 16px para ícones de tabela, subações e linhas compactas.
- 20px para sidebar, filtros, busca e ações principais.
- 24px para setas/dropdowns em cabeçalhos e selects.

Recomendação técnica: usar `lucide-react` apenas se o projeto já tiver instalado. Caso contrário, usar SVG inline ou componentes próprios. Não instalar biblioteca nova sem necessidade.

## 15. Responsividade

O arquivo Figma é desktop-first. Para implementação web real:

- Acima de 1280px: sidebar expandida ou colapsada conforme tela.
- Entre 1024px e 1279px: usar sidebar colapsada quando houver tabela/kanban.
- Abaixo de 1024px: transformar sidebar em drawer via Radix Dialog.
- Cards de métricas devem quebrar em grid responsivo.
- Tabelas devem permitir overflow horizontal.
- Kanban deve permitir scroll horizontal com colunas de largura fixa.

## 16. Do / Don't

Faça:

- Use Inter.
- Use área principal `#F9F9F9`.
- Use sidebar escura `#191919`.
- Use bordas finas e claras.
- Use altura compacta em tabela e controles.
- Use `#3780B7` para links e métricas.
- Use radius 4px para metric cards e 8px para opportunity cards/dropdowns.

Não faça:

- Não usar gradientes.
- Não usar sombras fortes nos cards principais.
- Não usar componentes grandes tipo landing page.
- Não usar azul em excesso; azul é acento, não fundo principal.
- Não substituir a sidebar escura por navegação clara.
- Não aumentar a altura das linhas da tabela sem necessidade.

## 17. Arquivos relacionados

Use este documento com:

```txt
/src/styles/tokens.css
/docs/dashboard-spec.md
```

O `tokens.css` é a fonte técnica de verdade para cores, tipografia, espaçamentos, bordas, radius e sombras. O `dashboard-spec.md` descreve como montar as telas e componentes no projeto.
