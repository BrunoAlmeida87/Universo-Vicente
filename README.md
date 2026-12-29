# Universo Vicente

**A história das minhas primeiras vezes.** Um registro familiar permanente da vida
de uma criança: marcos, memórias, fotos, vídeos, palavras, crescimento, pessoas e
lugares, organizados em linhas do tempo, constelações, livro de memórias e painéis.

É um aplicativo web estático, instalável e que funciona offline. **O site abre
direto com os dados do Vicente**, sem senha: eles vêm do arquivo
[`public/dados/vicente.json`](public/dados/vicente.json), publicado junto com o
aplicativo por decisão da família. Qualquer pessoa com o link pode vê-los; o site
pede aos buscadores que não o indexem. O que é criado ou editado no aplicativo fica
no navegador de cada aparelho.

> Leia o [guia de privacidade](docs/guia-privacidade.md) para saber quem vê o quê.

## O que tem

- **Início:** foto e nome, idade ao vivo, totais, últimos acontecimentos, próximos
  aniversários, resumo dos últimos 30 dias, memória surpresa, "neste dia", gráfico
  compacto, categorias mais registradas, "O que Vicente anda descobrindo?" (regras
  locais, sem IA) e "Há quanto tempo…".
- **Oito formas de explorar** (`#/explorar/…`): linha do tempo vertical,
  horizontal (com zoom), por categorias (15 raias), calendário, árvore de
  conquistas, constelação (canvas), livro de memórias e galeria.
- **Filtros no estilo Power BI:** E/OU, contadores, filtro cruzado, chips, filtros
  salvos e persistidos, busca sem acentos. Painel lateral no computador e folha
  inferior no celular. Clicar nos gráficos filtra.
- **Painel:** barras, linhas, áreas empilhadas, rosca, treemap, mapa de calor,
  dispersão e série temporal, comparação de períodos, exportação PNG/CSV e visão em
  tabela. Sem notas nem rankings: frequência de registro não é desenvolvimento.
- **Crescimento:** peso, comprimento/altura, perímetro cefálico, IMC, consultas,
  ganhos, tabela, exportação PDF/CSV e curvas da OMS a partir das tabelas oficiais.
- **Dicionário:** sete tipos (balbucio, vocalização, imitação, tentativa, palavra,
  expressão, frase), confirmação, pronúncia, contexto e várias visualizações.
- **Módulos especiais:** Primeiras vezes, Neste dia, Máquina do tempo, Comparar dois
  momentos, Memória surpresa, Pessoas (com linha do tempo própria), Mapa (offline,
  com agrupamento; ruas do OpenStreetMap só com consentimento), Retrospectiva em
  cartões exportáveis 1080×1920, Cartas para o futuro, Frases e histórias, Meu ano em
  pixels.
- **Cadastro completo:** criar, editar, duplicar, excluir com confirmação e
  restaurar; fotos (com câmera e compressão), vídeos, áudios; pessoas e categorias
  novas; memórias relacionadas; datas aproximadas, de mês, de ano, intervalos e sem
  data; prévia; rascunhos automáticos; registro rápido em texto livre com sugestões
  editáveis.
- **Dados:** exportação JSON, CSV e PDF; backup ZIP com mídias, também
  criptografado (`.uvbackup`); restauração com validação, prévia, duplicados e
  modos _mesclar_ ou _substituir_; histórico; formato versionado com migrações; JSON
  Schema documentado.
- **PWA:** instalável, offline, navegação inferior e botão flutuante no celular,
  barra lateral recolhível no computador, gestos, temas claro e escuro, redução de
  movimento.
- **Demonstração:** mais de 90 memórias fictícias, claramente marcadas, num
  espaço separado que pode ser removido.

## Rodar localmente

Requisitos: **Node.js 22.12 ou mais novo** e npm.

```bash
npm install
npm run dev        # http://localhost:5173
```

O aplicativo abre com os dados de `public/dados/vicente.json`. Para explorar com
dados fictícios, use **Configurações → Demonstração → Abrir demonstração**.

| Comando                 | O que faz                                                            |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Servidor de desenvolvimento                                          |
| `npm run build`         | Typecheck, build de produção em `dist/` e verificação de privacidade |
| `npm run preview`       | Serve o `dist/` localmente                                           |
| `npm run typecheck`     | TypeScript (`tsc -b`)                                                |
| `npm run lint`          | ESLint                                                               |
| `npm test`              | Testes unitários e de integração (Vitest)                            |
| `npm run test:e2e`      | Testes de ponta a ponta (Playwright, Chromium)                       |
| `npm run check:privacy` | Verifica se o `dist/` contém algo proibido                           |
| `npm run schema`        | Regenera o JSON Schema em `docs/schema/`                             |
| `npm run who:fetch`     | Regenera as tabelas da OMS a partir da fonte oficial                 |
| `npm run format`        | Prettier                                                             |

Para os testes de ponta a ponta, instale o navegador uma vez com
`npx playwright install chromium`.

A criptografia usa a Web Crypto API, que só funciona em **HTTPS ou em
`localhost`**. Para testar no celular pela rede local, use `npm run build &&
npm run preview -- --host` e abra o endereço por um túnel HTTPS, ou teste a versão
publicada.

## Publicar no GitHub Pages

O workflow `.github/workflows/deploy.yml` roda em todo push e pull request:
instalação, typecheck, lint, testes unitários, build com verificação de privacidade
e testes de ponta a ponta. **A publicação acontece somente a partir do branch
`main`**, depois que tudo passa.

1. **Pages disponível.** Num plano gratuito, o GitHub Pages exige repositório
   **público**. Este repositório foi feito para isso: ele contém só código e dados
   fictícios, e o build falha se encontrar algo proibido. A alternativa é um plano
   pago (o site publicado continua público na internet de qualquer forma).
2. **Ative o Pages:** _Settings → Pages → Build and deployment → Source: GitHub
   Actions_.
3. **Crie o branch `main`** a partir do branch de desenvolvimento e torne-o padrão
   em _Settings → General → Default branch_. O ambiente `github-pages` só aceita
   publicação a partir do branch padrão. Pela linha de comando:

   ```bash
   git push origin claude/charming-davinci-s975wf:main
   ```

4. A cada push em `main`, o site é publicado em
   `https://<usuario>.github.io/<repositorio>/`. Também é possível publicar
   manualmente em _Actions → CI e publicação → Run workflow_ (no branch `main`).

O caminho base (`/<repositorio>/`) é calculado automaticamente a partir de
`GITHUB_REPOSITORY`. Para um domínio próprio, defina `VITE_BASE=/` no build. As
rotas usam `#/…`, então funcionam no Pages sem configuração de servidor.

## Dados do Vicente

- **Onde ficam:** em [`public/dados/vicente.json`](public/dados/vicente.json), no
  formato do arquivo de marcos (perfil, pessoas, memórias, medidas e vocabulário)
  ou no formato exportado pelo próprio aplicativo.
- **Como entram:** na primeira visita, tudo é copiado para o navegador. A cada nova
  abertura, o aplicativo confere se o arquivo mudou e acrescenta o que é novo ou foi
  corrigido, sem apagar o que foi editado naquele navegador.
- **Para atualizar para todos:** troque o arquivo no GitHub (_Add file → Upload
  files_ na pasta `public/dados/`, com o mesmo nome `vicente.json`). A publicação
  roda sozinha. Veja o
  [guia de importação](docs/guia-importacao.md#atualizar-os-dados-do-site).
- **Edições no aplicativo** ficam só no navegador onde foram feitas. Para levá-las
  ao arquivo, baixe os dados em JSON (**Backup e dados → Dados do site**) e use esse
  arquivo como o novo `vicente.json`.
- **Fotos e vídeos** não são publicados: ficam no navegador e nos backups. Veja o
  [guia de backup](docs/guia-backup.md).

Os dados **não são sincronizados** entre aparelhos. Para levá-los a outro
aparelho, restaure um backup nele.

## Arquitetura

```text
src/
  app/          Inicialização, rotas (HashRouter, páginas sob demanda), splash
  pages/        Uma página por rota
  features/     Módulos com estado próprio (timeline, dashboard, mapa, retrospectiva…)
  components/   UI compartilhada (ui/, layout/, events/, filters/, media/, charts/)
  domain/       Esquemas Zod (fonte de verdade), categorias, rótulos, migrações
  lib/          Regras puras e testáveis: datas, idade, filtros, estatísticas…
  services/     Persistência (StorageAdapter, IndexedDB), dados do site, criptografia,
                backup, CSV, PDF, processamento de mídia
  stores/       Estado global (Zustand): sessão, dados, filtros, configurações, UI
  data/         Demonstração fictícia e tabelas oficiais da OMS
  styles/       Tailwind 4 e tokens da identidade visual
tests/e2e/      Playwright: fluxos, acessibilidade, resoluções, offline
docs/           Guias, modelo de dados e JSON Schema
scripts/        Verificação de privacidade, JSON Schema, OMS, ícones
```

- **Dados separados da interface:** as páginas leem os stores; os stores falam com
  `services/repository`, que fala com a interface `StorageAdapter`. Trocar o
  IndexedDB por um serviço privado autenticado no futuro não exige mudar páginas.
- **Fonte única de verdade:** `src/domain/schema.ts` gera tipos, validações e o
  JSON Schema. Veja o [modelo de dados](docs/modelo-de-dados.md).
- **Datas civis** com aritmética inteira (`src/lib/dates.ts`, `src/lib/age.ts`).
  Os resultados não dependem do fuso; a CI roda os testes em
  `America/Sao_Paulo`.

### Bibliotecas

React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Motion, Lucide, Recharts, D3,
Zustand, date-fns (pt-BR), idb (IndexedDB), Zod 4, vite-plugin-pwa (Workbox),
Leaflet + Supercluster + world-atlas (mapa), fflate (ZIP), jsPDF, html-to-image,
TanStack Virtual. Testes: Vitest, Testing Library, fake-indexeddb, Playwright e
axe-core.

## Documentação

- [Guia de privacidade](docs/guia-privacidade.md)
- [Guia de importação](docs/guia-importacao.md)
- [Guia de backup e restauração](docs/guia-backup.md)
- [Modelo de dados](docs/modelo-de-dados.md) e [JSON Schema](docs/schema/)
- [Identidade visual](docs/identidade-visual.md)
- [Progresso](PROGRESS.md) e [Roadmap](ROADMAP.md)
- [Instruções para agentes e colaboradores](AGENTS.md)

## Créditos

Curvas de crescimento: WHO Child Growth Standards (OMS, 2006), tabelas oficiais
publicadas pela OMS (veja `src/data/who/README.md`). Mapa offline: Natural Earth
via world-atlas. Ruas (opcional): © colaboradores do OpenStreetMap. Fontes:
Fraunces e Manrope (SIL Open Font License).
