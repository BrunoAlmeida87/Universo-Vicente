# Instruções para agentes e colaboradores

Leia este arquivo antes de alterar o projeto. Ele vale para pessoas e para agentes
de IA. Escreva código, comentários, textos de interface e documentação **em
português do Brasil**.

## Regras de privacidade (inegociáveis)

Este projeto guarda informações pessoais de uma criança. O repositório e o GitHub
Pages contêm **somente o aplicativo e dados fictícios de demonstração**.

- Nunca inclua no repositório ou no site: nome completo real da criança, data de
  nascimento real, fotografias ou vídeos pessoais, informações médicas, endereços,
  coordenadas privadas, relatos familiares reais, credenciais ou tokens.
- Dados reais ficam no cofre local criptografado de cada aparelho. Não crie
  mecanismos que enviem dados para fora do aparelho sem uma ação explícita e
  informada do usuário.
- Não use uma tela de senha em JavaScript para "proteger" arquivos públicos. Não
  guarde tokens do GitHub (ou qualquer outro) no frontend.
- Não apresente o armazenamento local como sincronização entre aparelhos.
- Nenhum analytics, rastreador, CDN, fonte remota ou script de terceiros. A CSP do
  build (`vite.config.ts`) só permite a própria origem e, com consentimento, as
  imagens de `tile.openstreetmap.org` no mapa.
- Nunca invente uma data de nascimento, datas de memórias, medidas, curvas,
  percentis ou interpretações médicas. Informação ausente é `null`, e a interface
  mostra um estado vazio ou um aviso.
- Não crie notas, rankings, metas, diagnósticos, avaliações clínicas automáticas
  nem comparações com outras crianças. Não invente habilidades adquiridas nem
  dependências clínicas entre conquistas.
- Sugestões automáticas (registro rápido, importações) são sempre revisadas pelo
  usuário antes de gravar.
- Dados de demonstração são fictícios, marcados com `isDemo: true`, e vivem num
  banco separado. Nunca os misture com dados reais.

O build roda `scripts/check-privacy.mjs`, e `src/test/privacy.test.ts` verifica o
código. Se um deles falhar, **corrija a causa**; não afrouxe a verificação.

## Comandos

```bash
npm install
npm run dev            # desenvolvimento
npm run typecheck      # tsc -b
npm run lint           # eslint
npm test               # vitest (rode com TZ=America/Sao_Paulo para reproduzir a CI)
npm run build          # tsc + vite build + verificação de privacidade
npm run test:e2e       # playwright (faz o build de produção antes)
npm run schema         # regenera docs/schema após mudar src/domain/schema.ts
```

Antes de cada commit: `npx prettier --check`, `npm run typecheck`,
`npm run lint` e `npm test`. Antes de concluir uma funcionalidade visível, rode
também o `npm run test:e2e`, que inclui axe nos temas claro e escuro, oito
resoluções e o modo offline.

## Convenções

- **Formatação:** Prettier com aspas simples e `printWidth` 180.
- **Imports:** alias `@/` → `src/`.
- **Rotas:** `react-router` (não `react-router-dom`) com `HashRouter`. Links
  internos usam `<Link to="/rota">`. Não use âncoras `#id` na página, porque o hash
  é a rota. Páginas novas são carregadas com `lazy()` em `src/app/App.tsx`, entram
  no menu em `src/components/layout/nav.ts` e nas listas de rotas dos testes
  (`tests/e2e/app.spec.ts` e `a11y.spec.ts`).
- **Datas:** strings civis `AAAA-MM-DD`. Use as funções de `src/lib/dates.ts` e
  `src/lib/age.ts`; nunca `new Date('AAAA-MM-DD')`, que interpreta a data em UTC.
  Precisões: `exact`, `approximate`, `month`, `year`, `range`, `unknown` (não existe
  `day`).
- **Dados:** a interface lê os stores (`src/stores/data.ts`, hooks em
  `src/hooks/useAppData.ts`) e grava com `useData().upsert`, `softDelete` e
  `restore`. Nada acessa o IndexedDB diretamente: tudo passa pelo `StorageAdapter`.
- **Esquema:** mudanças no formato começam em `src/domain/schema.ts`. Campos novos
  têm `.default(...)`. Mudanças incompatíveis incrementam `SCHEMA_VERSION` e ganham
  uma migração em `src/domain/migrations.ts`. Depois, `npm run schema` e atualize
  `docs/modelo-de-dados.md`.
- **Lógica pura em `src/lib/`**, com testes ao lado (`*.test.ts`). Páginas e
  componentes ficam finos.
- **Mídia:** use `storeProcessed` e `deleteStoredMedia`
  (`src/components/media/MediaUploader.tsx`), que chamam o processamento em
  `src/services/media/`. Fotos sempre perdem os metadados ao entrar. `MediaImage` respeita uma classe `aspect-*`
  explícita; sem ela, usa a proporção da própria mídia.
- **Citações:** use `quoted()` de `src/lib/text.ts` para não duplicar aspas.

## Interface

- Identidade em `docs/identidade-visual.md`. Use os tokens (`bg`, `surface`,
  `surface-2`, `ink`, `ink-soft`, `ink-faint`, `line`, `accent`, `gold`, `focus` e as
  cores da marca com `-deep`). **Não existem** `lavender`, `canvas` ou `danger`:
  uma classe inexistente do Tailwind não gera erro, apenas some.
- `cn()` só concatena classes; não resolve conflitos.
- Primitivos em `src/components/ui/`: `Button` (variantes `primary`, `secondary`,
  `ghost`, `danger`, `subtle`, `gold`), `IconButton` (com `label`), `Field`, `Input`,
  `Select`, `Switch`, `Segmented`, `Modal`, `EmptyState`. Para confirmar, use
  `await confirmDialog({ title, description, confirmLabel, tone })`; para avisos,
  `toast({ kind, title, description, action })`.
- Todo botão precisa funcionar. Exclusões pedem confirmação ou oferecem desfazer.
  Toda tela tem estado vazio e estado de erro.
- Respeite `prefers-reduced-motion` e a opção de reduzir movimento.
- Elementos sensíveis recebem `data-sensitive="media"` (fotos, vídeos, mapa) ou
  `data-sensitive="text"` (nome completo, data de nascimento, locais), para o modo
  discreto desfocá-los.
- **Gráficos:** siga `src/features/dashboard/chartTheme.ts`. No máximo 6 séries com
  nome mais "Outras" em cinza, cores atribuídas pela categoria
  (`useCategorySlots`), um único eixo vertical, texto nas cores de texto, e todo
  gráfico dentro de `ChartCard` (visão em tabela e exportação).

## Testes

- Unitários (Vitest, jsdom, fake-indexeddb): `src/**/*.test.ts`. Incluem idade e
  anos bissextos, datas aproximadas, fusos, ordenação, filtros, persistência,
  criptografia, backup, CSV, migrações, desempenho com 10.000 memórias e
  privacidade.
- Ponta a ponta (Playwright): `tests/e2e/`. Rodam contra o build de produção, com o
  caminho base do Pages e a CSP ativa.
- Dados de teste são sempre fictícios (`src/test/factories.ts`).

## Processo

- Atualize `PROGRESS.md` ao concluir uma etapa, e `ROADMAP.md` quando uma
  prioridade mudar.
- Um commit por funcionalidade, com mensagem em português explicando o porquê.
- Não declare como pronta uma funcionalidade simulada ou não testada.
