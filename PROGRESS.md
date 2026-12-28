# Progresso

Estado do projeto, na ordem de prioridade definida para o desenvolvimento.
Atualize este arquivo ao concluir cada etapa.

Legenda: ✅ concluído e testado · 🟡 concluído com limitação conhecida · ⏳ pendente

## Prioridades

| #   | Etapa                         | Estado | Onde                                                                                         |
| --- | ----------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| 1   | Arquitetura e modelo de dados | ✅     | `src/domain/`, `src/services/storage/`, [modelo de dados](docs/modelo-de-dados.md)           |
| 2   | Identidade visual             | ✅     | `src/styles/index.css`, `src/components/ui/`, [identidade visual](docs/identidade-visual.md) |
| 3   | Página inicial                | ✅     | `src/pages/HomePage.tsx`                                                                     |
| 4   | Linha do tempo vertical       | ✅     | `src/features/timeline/VerticalTimeline.tsx` (virtualizada)                                  |
| 5   | Linha do tempo horizontal     | ✅     | `HorizontalTimeline.tsx` (zoom, arrastar, teclado)                                           |
| 6   | Linha do tempo por categorias | ✅     | `SwimlaneTimeline.tsx` (15 raias)                                                            |
| 7   | Sistema de filtros            | ✅     | `src/lib/filters.ts`, `src/components/filters/`, `src/stores/filters.ts`                     |
| 8   | Cadastro de acontecimentos    | ✅     | `src/pages/EventFormPage.tsx`, `src/components/events/`                                      |
| 9   | Persistência e backup         | ✅     | `src/services/` ([guia de backup](docs/guia-backup.md))                                      |
| 10  | Deploy                        | 🟡     | CI verde; a publicação depende de configuração no GitHub (veja abaixo)                       |
| 11  | Demais módulos                | ✅     | Veja a lista a seguir                                                                        |

## Módulos

- ✅ **Oito visualizações:** vertical, horizontal, categorias, calendário, árvore
  de conquistas, constelação (canvas), livro de memórias, galeria em mosaico.
- ✅ **Filtros:** E/OU entre grupos, contadores por opção, filtro cruzado, chips
  removíveis, filtros salvos, persistência, busca sem acentos, painel lateral no
  computador e folha inferior no celular, clique em gráficos filtra.
- ✅ **Painel:** barras, linhas, áreas empilhadas, rosca, treemap, mapa de calor,
  dispersão, série temporal, comparação de períodos, PNG/CSV, visão em tabela,
  aviso de que frequência de registro não é desenvolvimento.
- ✅ **Crescimento:** peso, comprimento/altura, perímetro cefálico, IMC, consultas,
  ganhos, tabela, PDF/CSV, percentis e curvas da OMS a partir das tabelas LMS
  oficiais (0 a 5 anos). Sem o arquivo da OMS, as curvas ficam desativadas com
  aviso.
- ✅ **Dicionário:** sete tipos de registro, confirmação e pronúncia, com sete
  visualizações: A–Z, linha do tempo, acumulado, nuvem, evolução mensal, áudios e
  engraçadas.
- ✅ **Primeiras vezes, Neste dia, Máquina do tempo, Comparar dois momentos,
  Memória surpresa.**
- ✅ **Pessoas** com linha do tempo própria, aniversários (inclusive 29/02),
  palavras ditas para cada pessoa.
- ✅ **Mapa** com agrupamento, contorno offline e ruas do OpenStreetMap só com
  consentimento.
- ✅ **Retrospectiva** em cartões 1080×1920 (PNG ou ZIP), por ano civil ou por ano
  de vida.
- ✅ **Cartas para o futuro** (entrega por data ou idade, seladas),
  **Frases e histórias**, **Meu ano em pixels**.
- ✅ **Cadastro:** criar, editar, excluir com confirmação e desfazer, restaurar da
  lixeira, duplicar, mídias (câmera, compressão, remoção de metadados), novas
  pessoas e categorias, relações, datas aproximadas, prévia, rascunhos
  automáticos, registro rápido em texto livre com sugestões revisadas.
- ✅ **Dados:** JSON, CSV e PDF; backup ZIP com mídias e backup criptografado
  `.uvbackup`; restauração com validação, prévia, duplicados, mesclar ou
  substituir; histórico; versões com migração; JSON Schema em `docs/schema/`.
- ✅ **Privacidade:** demonstração separada, cofre AES-GCM com PBKDF2, bloqueio
  automático, modo discreto, remoção de GPS das fotos, CSP, sem rastreadores,
  verificação de privacidade no build.
- ✅ **PWA:** instalável, offline (Workbox), navegação inferior e botão flutuante no
  celular, barra lateral recolhível, temas claro e escuro, redução de movimento.
- ✅ **Arquivo de marcos:** importação local, pela interface, da estrutura com
  `profile`, `people` (mapa), `events`, `measurements`, `vocabulary` e `notes`.
  Campos `null` continuam "não informados" (com filtro próprio), datas exatas,
  aproximadas e só com mês são preservadas, as idades são calculadas a partir da
  data de nascimento, as medidas e palavras ficam ligadas às memórias, e as
  relações viram galhos da árvore. A reimportação é incremental pelo `id`: novos,
  atualizados, mantidos (editados neste aparelho) e iguais, sem duplicar. Um
  arquivo real foi conferido localmente: 43 de 43 acontecimentos, 1.032 campos
  comparados um a um, 43 idades calculadas, e nada novo na reimportação. O
  arquivo não está no repositório nem no build.
- ✅ **Demonstração:** 99 memórias fictícias, 10 pessoas, 36 palavras, 12 medidas,
  10 histórias e 3 cartas, num espaço separado e removível.

## Testes

Última execução completa: **176 testes unitários em 25 arquivos** (mais 2 que só
rodam com um arquivo real local, veja o [guia de importação](docs/guia-importacao.md))
e **26 testes de ponta a ponta**, todos passando.

| Área                                                                                                                  | Onde                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Idade, anos bissextos, datas aproximadas, fusos                                                                       | `src/lib/age.test.ts`, `src/lib/dates.test.ts`, `src/test/env.test.ts`     |
| Ordenação, filtros, estatísticas                                                                                      | `src/lib/filters.test.ts`, `src/features/timeline/timeline.test.ts`        |
| Persistência, cofre e criptografia                                                                                    | `src/services/storage/vault.test.ts`, `src/services/crypto/crypto.test.ts` |
| Importação, exportação, backup, CSV, migrações, JSON Schema                                                           | `src/services/backup.test.ts`, `csv.test.ts`, `src/domain/*.test.ts`       |
| Arquivo de marcos, importação incremental sem perdas, árvore a partir das relações                                    | `src/services/importAdapters.test.ts`, `src/lib/tree.test.ts`              |
| Desempenho com 10.000 memórias                                                                                        | `src/test/performance.test.ts`                                             |
| Privacidade (sem rastreadores, URLs externas ou credenciais)                                                          | `src/test/privacy.test.ts`, `scripts/check-privacy.mjs`                    |
| Módulos (OMS, palavras, cartas, pixels, retrospectiva, mapa, momentos)                                                | `src/lib/*.test.ts`, `src/features/map/places.test.ts`                     |
| Fluxos completos, cofre, importação de marcos, filtros, crescimento, dicionário, pessoas, cartas, mapa, retrospectiva | `tests/e2e/app.spec.ts`                                                    |
| Offline e caminho base do Pages                                                                                       | `tests/e2e/app.spec.ts`                                                    |
| Resoluções 360×800 a 3840×2160 sem rolagem horizontal                                                                 | `tests/e2e/app.spec.ts`                                                    |
| Acessibilidade (axe, contraste) nas 20 telas, temas claro e escuro, teclado, movimento reduzido                       | `tests/e2e/a11y.spec.ts`                                                   |

## Limitações conhecidas

- **Publicação:** o repositório é privado e só tem o branch de desenvolvimento. A
  publicação roda a partir de `main`. É preciso criar `main`, torná-lo o branch
  padrão e ativar o Pages (_Source: GitHub Actions_). No plano gratuito do GitHub,
  o Pages exige repositório público (veja o README).
- **Sem sincronização:** cada aparelho tem seu cofre; a troca de dados é por
  backup. A interface `StorageAdapter` está pronta para um serviço privado
  autenticado.
- **Vídeos** são guardados como foram gravados; alguns celulares incluem a
  localização no arquivo. O aplicativo avisa ao adicionar.
- **HEIC:** depende do navegador conseguir abrir a imagem (Safari consegue; no
  Chrome para computador, converta para JPEG antes).
- **Safari (iPhone e Mac):** o navegador pode apagar dados de sites não usados por
  7 dias. No iPhone, **adicione o aplicativo à Tela de Início** e faça backups.
- **Navegadores testados automaticamente:** apenas Chromium. Firefox e Safari não
  têm testes automatizados.
- **Um perfil por cofre:** não há suporte a várias crianças no mesmo cofre.
