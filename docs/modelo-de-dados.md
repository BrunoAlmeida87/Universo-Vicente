# Modelo de dados

Versão do formato: **1** (`SCHEMA_VERSION` em `src/domain/schema.ts`).

Os esquemas [Zod](https://zod.dev) em `src/domain/schema.ts` são a **fonte única
de verdade**. Eles geram os tipos TypeScript, validam toda importação e produzem o
JSON Schema publicado em [`docs/schema/`](schema/) (`npm run schema`).

## Princípios

1. **Ausente é `null`, nunca inventado.** Data de nascimento, data de uma memória,
   coordenadas e medidas que não se sabe ficam `null`. O aplicativo mostra avisos
   e estados vazios em vez de supor valores. Isso vale também para campos que têm
   um valor padrão (importância, "primeira vez", tipo de origem, certeza de uma
   palavra, tipo de medida): o padrão só preenche um registro **novo criado no
   app**. Um arquivo que traz `null` mantém `null`, que a interface mostra como
   "não informado" (com filtro próprio) até a família preencher.
2. **Datas civis.** `AAAA-MM-DD`, sem horário e sem fuso. Todos os cálculos
   (idade, intervalos, "neste dia", anos bissextos) usam aritmética de datas
   inteiras, então o resultado não muda com o fuso horário do aparelho.
3. **A idade nunca é gravada.** Ela é calculada na hora a partir de `profile.birthDate`
   e da data de cada memória (`src/lib/age.ts`). Corrigir a data de nascimento
   corrige todas as idades.
4. **Fatos separados de relatos e interpretações:**
   - `description`: o fato observado;
   - `originalReport`: o relato como foi contado;
   - `parentNotes`: palavras e sentimentos dos pais;
   - `developmentNotes`: interpretações sobre desenvolvimento, opcionais e escritas
     pela família;
   - `source` / `sourceType`: quem contou e de que natureza é a informação.
5. **Nada é apagado de imediato.** Excluir preenche `deletedAt` (lixeira). Cada
   memória guarda um histórico de alterações.
6. **Demonstração marcada.** Todo item fictício tem `isDemo: true` e vive num
   banco separado dos dados do Vicente.

## Arquivo de dados (`Dataset`)

```text
{
  format: "universo-vicente",   // identificador do formato
  schemaVersion: 1,             // versão (migrada automaticamente na importação)
  exportedAt, isDemo,
  profile,                      // a criança
  categories, people, events, words, growth, letters, stories, skillLinks, savedFilters
}
```

| Coleção        | Tipo                                           | Tela principal                  |
| -------------- | ---------------------------------------------- | ------------------------------- |
| `profile`      | Perfil da criança (um só)                      | Configurações → Perfil          |
| `events`       | Memórias e acontecimentos                      | Linhas do tempo, Painel, Início |
| `people`       | Pessoas da família e do convívio               | Pessoas                         |
| `categories`   | 15 categorias padrão e as criadas pela família | Configurações → Categorias      |
| `words`        | Dicionário do Vicente                          | Dicionário                      |
| `growth`       | Medidas de crescimento                         | Crescimento                     |
| `letters`      | Cartas para o futuro                           | Cartas                          |
| `stories`      | Frases, histórias e curiosidades               | Frases e histórias              |
| `skillLinks`   | Ligações da árvore de conquistas               | Explorar → Árvore               |
| `savedFilters` | Filtros salvos                                 | Painel de filtros               |

## Perfil (`profile`)

| Campo                     | Tipo                       | Observações                                                       |
| ------------------------- | -------------------------- | ----------------------------------------------------------------- |
| `displayName`             | texto                      | Nome usado nos textos ("Vicente")                                 |
| `fullName`                | texto \| null              | Opcional; desfocado no modo discreto; nunca exportado nas imagens |
| `birthDate`               | data \| null               | **null enquanto não for informada**: idades não são calculadas    |
| `birthTime`, `birthPlace` | texto \| null              | Opcionais                                                         |
| `sex`                     | `male` \| `female` \| null | Usado **apenas** para escolher a tabela da OMS                    |
| `heroBlobId`              | texto \| null              | Foto principal                                                    |
| `bookTitle`, `coverQuote` | texto \| null              | Capa do livro de memórias                                         |
| `isFictional`             | booleano                   | Perfil da demonstração                                            |

## Memória (`events`)

| Campo                                 | Tipo                                        | Padrão              | Observações                                                           |
| ------------------------------------- | ------------------------------------------- | ------------------- | --------------------------------------------------------------------- |
| `id`                                  | texto                                       | —                   | Único. Gerado na importação quando ausente                            |
| `date`                                | data \| null                                | —                   | Data ou início do intervalo. `null` = sem data confirmada             |
| `datePrecision`                       | ver abaixo                                  | `exact`             |                                                                       |
| `dateEnd`                             | data \| null                                | null                | Fim do intervalo (`range`)                                            |
| `title`                               | texto                                       | —                   | Obrigatório                                                           |
| `shortDescription`                    | texto                                       | ""                  | Resumo de uma linha                                                   |
| `description`                         | texto                                       | ""                  | Fato observado                                                        |
| `categories`                          | ids[]                                       | []                  | Várias categorias por memória                                         |
| `primaryCategory`                     | id \| null                                  | null                | Define a cor e a raia principal                                       |
| `subcategories`, `tags`               | texto[]                                     | []                  |                                                                       |
| `people`                              | ids[]                                       | []                  | Pessoas presentes                                                     |
| `location`                            | `{name, latitude, longitude}` \| null       | null                | Coordenadas opcionais, nunca enviadas a terceiros                     |
| `importance`                          | 1–5 \| null                                 | 3                   | Importância **afetiva**, não avaliação. `null` = não informada        |
| `isFirstTime`                         | booleano \| null                            | false               | Alimenta "Primeiras vezes". `null` = não informado                    |
| `isFavorite`                          | booleano                                    | false               |                                                                       |
| `achievementPhrase`                   | texto \| null                               | null                | Completa "Há X dias Vicente …"                                        |
| `media`                               | `MediaRef[]`                                | []                  | Fotos, vídeos, áudios e documentos                                    |
| `relatedEvents`                       | ids[]                                       | []                  | Memórias relacionadas (formam os galhos da árvore)                    |
| `parentNotes`                         | texto                                       | ""                  | Palavras dos pais                                                     |
| `developmentNotes`                    | texto                                       | ""                  | Interpretações, separadas dos fatos                                   |
| `originalReport`                      | texto                                       | ""                  | Relato original                                                       |
| `source`                              | texto                                       | ""                  | Ex.: "Relato do pai"                                                  |
| `sourceType`                          | ver abaixo \| null                          | `observacao-direta` | `null` = não informado                                                |
| `recordedBy`                          | id \| null                                  | null                | Pessoa que registrou                                                  |
| `visibility`                          | `private` \| `family`                       | `private`           | Reservado para um futuro serviço privado da família                   |
| `comments`                            | `{id, author, personId, text, createdAt}[]` | []                  |                                                                       |
| `history`                             | `{at, action, fields, note}[]`              | []                  | `created`, `updated`, `deleted`, `restored`, `imported`, `duplicated` |
| `isDemo`                              | booleano                                    | false               |                                                                       |
| `deletedAt`, `createdAt`, `updatedAt` | data e hora ISO \| null                     | null                | `deletedAt` preenchido = na lixeira                                   |

### Precisão da data (`datePrecision`)

| Valor         | Significado         | Como `date` é guardado           | Exibição                                                  |
| ------------- | ------------------- | -------------------------------- | --------------------------------------------------------- |
| `exact`       | Dia exato           | `2025-03-14`                     | 14 de março de 2025                                       |
| `approximate` | Por volta de        | `2025-03-14`                     | Por volta de 14 de março de 2025                          |
| `month`       | Só o mês            | `2025-03-01`                     | Março de 2025                                             |
| `year`        | Só o ano            | `2025-01-01`                     | Em 2025                                                   |
| `range`       | Intervalo           | `date` = início, `dateEnd` = fim | 10 de julho de 2025 — 14 de julho de 2025                 |
| `unknown`     | Sem data confirmada | `null`, ou uma estimativa de mês | Data não confirmada (ou "Data incerta (≈ março de 2025)") |

Regras de uso:

- Ordenação: memórias sem data vão para o fim (também na ordem decrescente); as
  de mês e ano são ordenadas pelo primeiro dia.
- "Neste dia" usa apenas memórias com dia (`exact` e `approximate`). "Máquina do
  tempo" e "Comparar" também consideram `month` e `range`, nunca `year` ou
  `unknown`.
- A idade só aparece sem "≈" para datas exatas; nas demais precisões é exibida
  como aproximada.

### Tipo de origem (`sourceType`)

`observacao-direta` (presenciado por quem registrou), `relato-familiar`,
`relato-escola`, `registro-saude`, `foto-video`, `outro`.

### Mídia (`MediaRef`)

| Campo                                                    | Observações                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `id`, `type`                                             | `photo`, `video`, `audio` ou `document`                                                                |
| `blobId`                                                 | Arquivo guardado localmente (store `blobs`, criptografado no cofre). Miniaturas usam `<blobId>__thumb` |
| `url`                                                    | Endereço externo opcional; **não é baixado automaticamente**                                           |
| `mime`, `name`, `size`, `width`, `height`, `durationSec` | Metadados técnicos                                                                                     |
| `caption`, `people`, `isCover`                           | Legenda, pessoas na foto, capa da memória                                                              |
| `takenAt`                                                | Data em que a foto foi tirada (lida do arquivo antes de remover os metadados)                          |

## Outras coleções

### Pessoa (`people`)

`id`, `name`, `relation` (`mae`, `pai`, `avo-materna`, `avo-materno`, `avo-paterna`,
`avo-paterno`, `irmao`, `tio`, `primo`, `padrinho`, `amigo`, `escola`, `saude`, `pet`,
`outro`), `nickname`, `color`, `avatarBlobId`,
`birthday` (`MM-DD` ou `AAAA-MM-DD`; o ano é opcional), `notes`, `order`, mais os
campos comuns (`isDemo`, `deletedAt`, `createdAt`, `updatedAt`).

### Categoria (`categories`)

`id`, `label`, `description`, `color`, `colorDeep`, `icon` (nome de ícone Lucide),
`constellation`, `subcategories`, `order`, `hidden`, `builtIn`.

As 15 categorias padrão: `motricidade-ampla`, `motricidade-fina`,
`linguagem-expressiva`, `linguagem-receptiva`, `cognicao`, `imitacao`,
`comunicacao-gestual`, `socioemocional`, `autonomia`, `musicalidade`,
`alimentacao`, `saude`, `crescimento`, `experiencias`, `memorias-afetivas`.
Memórias sem categoria aparecem como "Sem categoria".

### Palavra (`words`)

| Campo                                    | Observações                                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `word`                                   | Palavra pretendida ("água")                                                                                 |
| `pronunciation`                          | Como a criança fala ("aba")                                                                                 |
| `kind`                                   | `balbucio`, `vocalizacao`, `imitacao`, `tentativa`, `palavra`, `expressao`, `frase`                         |
| `confirmation`                           | `incerta`, `provavel`, `confirmada` ou `null` (não informada)                                               |
| `firstAttemptDate`, `firstConfirmedDate` | data \| null                                                                                                |
| `recordedDate`                           | Data em que a família registrou ter ouvido (ex.: a data da memória ligada). Não é tentativa nem confirmação |
| `meaning`, `context`, `notes`, `tags`    | Texto livre                                                                                                 |
| `saidTo`                                 | ids de pessoas                                                                                              |
| `media`, `eventId`                       | Áudio/vídeo e memória relacionada                                                                           |
| `isFunny`                                | Para a seção de palavras engraçadas                                                                         |

### Medida (`growth`)

`date` (obrigatória), `weightKg`, `lengthCm`, `headCm` (cada um opcional),
`measurementMethod` (`deitado` \| `em-pe`), `kind` (`consulta` \| `casa` \| `outro` \|
`null` = não informado), `professional`, `place`, `notes` e `eventId` (a memória em
que a medida foi registrada, ou `null`). O IMC é calculado, nunca gravado. Os percentis
usam as tabelas LMS oficiais da OMS (0 a 5 anos) em
`src/data/who/who-growth-standards.json`; sem elas, as curvas ficam desativadas.

### Carta (`letters`)

`title`, `body`, `author`, `authorPersonId`, `writtenAt`, entrega por data
(`deliverAt`) **ou** por idade (`deliverAtAge: {years, months}`), `sealed`. A
entrega por idade só é calculada quando há data de nascimento (29 de fevereiro
vira 28 de fevereiro em anos não bissextos). "Selada" é um combinado da família:
o conteúdo já está criptografado no cofre como todo o resto.

### Frase ou história (`stories`)

`kind` (`frase` \| `historia` \| `curiosidade`), `text` (obrigatório), `title`,
`context`, `date` (opcional), `people`, `tags`, `eventId`.

### Ligação da árvore (`skillLinks`)

`fromEventId`, `toEventId`, `track` (nome da trilha), `note`. É uma relação
**configurada pela família** entre duas memórias registradas. Não representa
dependência clínica nem uma sequência esperada de desenvolvimento.

A árvore de conquistas junta duas fontes (`src/lib/tree.ts`):

- **Relações entre memórias** (`relatedEvents`): cada par vira um galho, orientado
  da memória mais antiga para a mais recente. As memórias ligadas entre si formam
  um grupo, e a trilha do grupo é a categoria que mais se repete nele (no empate,
  a categoria principal da memória mais antiga). Sem categoria comum, o grupo vai
  para "Memórias relacionadas". Basta a relação estar gravada em uma das duas
  memórias.
- **Ligações criadas aqui** (`skillLinks`): quando a família liga duas memórias que
  já têm uma relação, vale a ligação, com a trilha e a nota escolhidas.

### Filtro salvo (`savedFilters`)

`id`, `name`, `filter` (o estado do filtro: texto, categorias, pessoas, períodos,
modo E/OU…), `createdAt`.

## Armazenamento local

Cada espaço é um banco IndexedDB com uma _store_ por coleção, mais `profile`, `meta`
(configurações, rascunhos, histórico de importações e backups), `blobs` (arquivos de
mídia) e `vault`:

- `universo-vicente-site`: os dados do Vicente, copiados de `dados/vicente.json` e
  sincronizados a cada abertura (`src/services/siteData.ts`). Em `meta` ficam a soma de
  verificação do último arquivo aplicado (`siteDataHash`) e o resumo da última leitura
  (`siteDataSync`). Um registro com `updatedAt` foi criado ou editado no navegador e é
  mantido quando o arquivo muda;
- `universo-vicente-demo`: a demonstração fictícia;
- `universo-vicente-private`: o cofre criptografado, fora da interface por enquanto.
  Nele, cada registro é gravado como `{ key, iv, ct }` (AES-GCM).

O acesso passa pela interface `StorageAdapter` (`src/services/storage/types.ts`).
As páginas não conhecem o IndexedDB.

## Versões e migrações

- Todo arquivo exportado tem `format` e `schemaVersion`.
- Arquivos sem `schemaVersion` (listas geradas fora do app) são tratados como
  versão 0 e migrados.
- Um arquivo de versão **mais nova** do que a suportada é recusado com uma mensagem,
  sem gravar nada.

### Como evoluir o formato

1. Altere os esquemas em `src/domain/schema.ts`. Campos novos devem ter padrão
   (`.default(...)`), para que arquivos antigos continuem válidos.
2. Se um campo mudar de sentido ou de forma: incremente `SCHEMA_VERSION` e
   adicione a migração `N: (data) => {...}` em `src/domain/migrations.ts`, com
   teste em `migrations.test.ts`.
3. Rode `npm run schema` para atualizar `docs/schema/` (o teste
   `jsonSchema.test.ts` falha se esquecer) e atualize este documento.
