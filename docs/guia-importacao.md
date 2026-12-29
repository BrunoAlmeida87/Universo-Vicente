# Guia de importação e atualização dos dados

Este guia explica de onde vêm os dados do Vicente, como atualizá-los para todos e
como importar outros arquivos no aplicativo.

## 1. Os dados do site

O site abre direto com os dados de
[`public/dados/vicente.json`](../public/dados/vicente.json), publicados junto com o
aplicativo por decisão da família (qualquer pessoa com o link pode vê-los; veja o
[guia de privacidade](guia-privacidade.md)). Na primeira visita, tudo é copiado
para o navegador; a cada nova abertura, o aplicativo confere se o arquivo mudou.

### Atualizar os dados do site

1. Prepare o novo arquivo: uma versão nova do arquivo de marcos (mesma estrutura,
   com os mesmos `id` para os registros que já existiam), ou os dados exportados em
   **Backup e dados → Dados do site → Baixar dados em JSON**.
2. No GitHub, abra a pasta `public/dados/`, escolha **Add file → Upload files** e
   envie o arquivo com o nome **`vicente.json`**, substituindo o atual.
3. A CI roda os testes (inclusive o que confere que nenhum campo do arquivo se
   perde) e publica o site em alguns minutos.
4. Em cada aparelho, ao abrir o site, aparece o aviso "Dados do site atualizados"
   com o resumo: registros novos, atualizados e editados ali que foram mantidos.

Regras da atualização, pelo `id` de cada registro:

- **novo** no arquivo → acrescentado;
- **mudou** no arquivo e não foi editado naquele navegador → atualizado, com os
  campos alterados no histórico da memória;
- **editado naquele navegador** → mantido. Para voltar à versão do arquivo, use
  **Descartar edições deste navegador**;
- **removido** do arquivo → continua no navegador (nada é apagado sozinho).

### Completar o perfil

Em **Configurações → Perfil** dá para completar o que o arquivo não traz:

- **Nome exibido** (ex.: "Vicente"), usado em todos os textos;
- **Data de nascimento**. Enquanto ela não for informada, o aplicativo não
  calcula idades e mostra um aviso; nunca usa uma data inventada;
- opcionalmente: nome completo, hora e local do nascimento, sexo (usado apenas
  para escolher a tabela da OMS no Crescimento) e a foto principal.

O que é preenchido aqui fica neste navegador. Para que valha para todos, inclua no
arquivo de dados (o perfil do arquivo de marcos aceita `name` e `birthDate`; o
formato exportado pelo aplicativo traz o perfil completo).

> A demonstração fica num espaço separado. Se você estiver nela, o aplicativo
> avisa antes de importar dados reais ali.

## 2. Formas de registrar

| Forma                             | Quando usar                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nova memória** (botão `+`)      | Uma memória por vez, com fotos, vídeos, pessoas, local e relações                                                                                                                     |
| **Registro rápido**               | Escrever uma frase livre ("hoje ele bateu palmas na casa da avó"); o aplicativo sugere data, categorias e pessoas com regras locais, sem IA. Você revisa e edita tudo antes de salvar |
| **Planilha CSV**                  | Muitas memórias de uma vez, escritas no Excel, Google Planilhas ou LibreOffice                                                                                                        |
| **Arquivo JSON**                  | Dados vindos de outra ferramenta ou preparados com ajuda do ChatGPT                                                                                                                   |
| **Backup** (`.uvbackup` / `.zip`) | Trazer tudo de outro aparelho (veja o [guia de backup](guia-backup.md))                                                                                                               |

Toda importação abre uma **prévia**: quantos itens são novos, atualizados ou
iguais, os prováveis duplicados, os registros inválidos (com o motivo) e as
pessoas e categorias que serão criadas. **Nada é gravado antes da sua revisão.**

## 3. Planilha CSV

Em **Backup e dados → Restaurar ou importar → Modelo de planilha**, baixe um CSV
com todas as colunas e uma linha de exemplo.

- Separador vírgula ou ponto e vírgula (o Excel em português usa `;`); os dois
  são detectados automaticamente. Codificação UTF-8.
- Os cabeçalhos podem estar em inglês (`title`, `date`…) ou em português
  (`Título`, `Data`, `Precisão da data`, `Categorias`, `Pessoas`, `Local`…), com ou
  sem acentos.
- Listas (categorias, pessoas, etiquetas) são separadas por `|` ou `;` dentro da
  célula: `Mamãe|Vovó Cida`.
- Apenas a coluna **Título** é obrigatória.

### Colunas principais

| Coluna                               | Aceita                                                                                                                            | Observações                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Título` (`title`)                   | texto                                                                                                                             | Obrigatória                                                                               |
| `Data` (`date`)                      | `2025-03-14`, `14/03/2025`, `14/03/25`, `06/2025` ou `2025-06` (só o mês), `2025` (só o ano)                                      | Vazia = data desconhecida. Uma data não reconhecida vira desconhecida, com aviso na linha |
| `Precisão da data` (`datePrecision`) | `exata`, `aproximada`, `mês`, `ano`, `intervalo`, `desconhecida` (ou `exact`, `approximate`, `month`, `year`, `range`, `unknown`) | Vazia = deduzida da data                                                                  |
| `Data final` (`dateEnd`)             | data                                                                                                                              | Só para intervalos                                                                        |
| `Resumo`, `Descrição`                | texto                                                                                                                             | A descrição é o fato observado                                                            |
| `Relato original`                    | texto                                                                                                                             | O relato como foi contado                                                                 |
| `Palavras dos pais`                  | texto                                                                                                                             | Sentimentos e citações (aparecem no livro)                                                |
| `Interpretação` (`developmentNotes`) | texto                                                                                                                             | Interpretações sobre desenvolvimento, separadas dos fatos. Preencha só se quiser          |
| `Categorias`, `Categoria principal`  | ids (`motricidade-ampla`) ou nomes (`Motricidade ampla`)                                                                          | Nomes desconhecidos viram categorias novas, depois da revisão                             |
| `Pessoas`                            | nomes, apelidos ou ids                                                                                                            | Pessoas desconhecidas são criadas, depois da revisão                                      |
| `Local`, `latitude`, `longitude`     | texto e números (`-23,55` ou `-23.55`)                                                                                            | Coordenadas são opcionais                                                                 |
| `Importância`                        | 1 a 5                                                                                                                             | Padrão 3                                                                                  |
| `Primeira vez`, `Favorito`           | `sim`, `s`, `x`, `1`, `true`                                                                                                      | Qualquer outro valor = não                                                                |
| `Frase da conquista`                 | ex.: `começou a andar`                                                                                                            | Usada em "Há quanto tempo…"                                                               |
| `Origem`, `Tipo de origem`           | texto; `observação direta`, `relato familiar`, `relato da escola`, `registro de saúde`, `foto ou vídeo`, `outro`                  | Tipo vazio = `outro`                                                                      |
| `id`                                 | texto                                                                                                                             | Vazio = gerado. Preencha para atualizar uma memória existente                             |

Para **atualizar** memórias, exporte um CSV (**Backup e dados → Exportar → CSV**),
edite e importe de volta com **Mesclar**. Linhas com um `id` existente atualizam
só as colunas do CSV: mídias, relações, comentários e histórico são preservados.

Fotos e vídeos não viajam no CSV: adicione-os depois, na memória.

## 4. Arquivo JSON

O formato é descrito pelo JSON Schema em [`docs/schema/`](schema/):

- [`universo-vicente.schema.json`](schema/universo-vicente.schema.json): o arquivo
  completo (perfil, memórias, pessoas, categorias, palavras, medidas, cartas,
  histórias, filtros salvos);
- [`evento.schema.json`](schema/evento.schema.json): uma memória;
- [`exemplo-importacao.json`](schema/exemplo-importacao.json): um exemplo
  fictício com data exata, só o mês, intervalo e sem data.

Os arquivos são gerados a partir do código (`npm run schema`), e um teste garante
que estão em dia. Veja também o [modelo de dados](modelo-de-dados.md).

Também são aceitos uma lista simples de memórias (`[{...}, {...}]`) e um objeto
`{ "events": [...] }`. Na importação:

- `id` é opcional (gerado quando ausente);
- `date` ausente vira `null` com precisão `unknown`. **Nunca escreva uma data que
  você não sabe**: use `"date": null` ou a precisão adequada (`month`, `year`,
  `approximate`);
- em `people` e `categories`, nomes funcionam como ids (sem diferenciar acentos e
  maiúsculas, incluindo apelidos das pessoas). Nomes desconhecidos aparecem na
  prévia e só são criados ao confirmar;
- registros inválidos são listados e ignorados; os demais são importados.

Exemplo mínimo:

```json
{
  "format": "universo-vicente",
  "schemaVersion": 1,
  "events": [
    {
      "title": "Primeiro sorriso de resposta",
      "date": "2025-03-14",
      "datePrecision": "exact",
      "description": "Sorriu quando a mãe falou com ele.",
      "originalReport": "Contado pela mãe no mesmo dia.",
      "categories": ["socioemocional"],
      "people": ["Mamãe"],
      "isFirstTime": true
    },
    { "title": "Uma história sem data confirmada", "date": null, "datePrecision": "unknown" }
  ]
}
```

### Arquivo de marcos (estrutura com `people`, `measurements` e `vocabulary`)

O aplicativo também lê, sem conversão manual, o arquivo de marcos em que o perfil,
as pessoas, as medições e os registros de linguagem vêm junto com as memórias.
A estrutura é reconhecida sozinha; o exemplo abaixo é fictício e há um arquivo
completo em [`src/test/fixtures/estrutura-marcos.exemplo.json`](../src/test/fixtures/estrutura-marcos.exemplo.json).

```json
{
  "schemaVersion": "1.0",
  "asOf": "2025-11-30",
  "locale": "pt-BR",
  "timeZone": "America/Sao_Paulo",
  "profile": { "name": "Teo", "birthDate": "2024-09-02" },
  "people": { "pai": "Papai", "mae": "Mamãe", "dinda": "Dinda Lúcia" },
  "notes": ["Campos nulos indicam informação pendente."],
  "events": [
    {
      "id": "fic-001",
      "date": "2024-12-20",
      "datePrecision": "exact",
      "title": "Sorriso de resposta",
      "categories": ["socioemocional"],
      "people": ["mae"],
      "importance": null,
      "isFirstTime": true,
      "relatedEvents": []
    }
  ],
  "measurements": [{ "eventId": "fic-001", "date": "2024-12-20", "weightKg": 6.1, "heightCm": 61.0, "headCircumferenceCm": null }],
  "vocabulary": [{ "eventId": "fic-001", "text": "aaa", "type": "vocalização" }]
}
```

Como cada parte é lida (a prévia da importação lista tudo em **Como o arquivo foi
interpretado**):

| No arquivo                  | No aplicativo                                                                                                                                                                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile.name`              | Nome de exibição. A data de nascimento só entra no perfil se você deixar ligada a opção **Atualizar o perfil** (ela vem ligada quando o perfil ainda não tem data). Todas as idades são calculadas a partir dela, nunca gravadas                                             |
| `people` (mapa id → nome)   | Pessoas com o mesmo id. `pai`, `mae`, `avo-paterna` etc. viram o parentesco; ids sem parentesco conhecido ficam como "Outro", para você ajustar em **Pessoas**                                                                                                               |
| `events`                    | Memórias com todos os campos, inclusive `datePrecision` (exata, aproximada, só o mês…) e `relatedEvents`                                                                                                                                                                     |
| `measurements`              | Medidas de crescimento: `heightCm` → comprimento, `headCircumferenceCm` → perímetro cefálico. A medida fica ligada à memória (`eventId`); método e tipo de medição ficam "não informados"                                                                                    |
| `vocabulary`                | Entradas do dicionário ligadas à memória. A data da memória vira a **data do registro** (não a de uma tentativa ou confirmação), e a certeza fica "não informada". Um tipo sem equivalente (ex.: "chamado") entra como "Palavra", com o tipo original guardado como etiqueta |
| `notes`, `asOf`, `timeZone` | Mostrados na prévia e guardados no histórico de importações (**Backup e dados**)                                                                                                                                                                                             |
| `null` em qualquer campo    | Continua `null` e aparece como "não informado", com filtro próprio. Nada é preenchido por suposição                                                                                                                                                                          |

As relações (`relatedEvents`) formam os galhos da **Árvore**: cada par liga a
memória mais antiga à mais recente, agrupado pela área que as duas têm em comum.
A árvore organiza lembranças; não indica pré-requisitos nem dependências clínicas.

### Importar de novo: só o que é novo ou mudou

Os registros são reconhecidos pelo `id`. Ao importar um arquivo que já foi
importado antes (por exemplo, a versão do mês seguinte), a prévia separa:

- **Novos:** ids que ainda não existem neste espaço. São acrescentados.
- **Atualizados:** registros que mudaram no arquivo e que você não editou aqui. Os
  campos alterados aparecem na prévia e entram no histórico da memória.
- **Mantidos:** registros que você editou neste aparelho depois da importação.
  Suas edições são preservadas, a menos que você ligue **Substituir N registros
  editados neste aparelho**.
- **Iguais:** nada muda. Reimportar o mesmo arquivo não duplica nada.

Fotos, comentários e o histórico que você acrescentou no app são mantidos quando
o arquivo não os traz, e uma memória que você mandou para a lixeira continua na
lixeira. O perfil é atualizado campo a campo, só com o que o arquivo informa.

## 5. Preparar relatos com o ChatGPT (opcional)

Para transformar relatos soltos (mensagens, anotações, um diário) em JSON:

1. Em **Backup e dados → Preparar com o ChatGPT → Ver instruções**, copie o texto.
   Ele já traz as regras (não inventar datas, fatos, habilidades ou diagnósticos;
   separar fato, relato original, palavras dos pais e interpretação), os ids das
   suas categorias e o JSON Schema de uma memória.
2. Cole no ChatGPT e acrescente as lembranças no final.
3. Salve a resposta como um arquivo `.json` (ex.: `memorias-marco.json`).
4. Importe em **Backup e dados → Restaurar ou importar** e revise a prévia: datas,
   categorias, pessoas novas e registros recusados.
5. Depois de importar, abra as memórias e confira os textos. O que o ChatGPT
   escreveu é uma sugestão, não um registro confirmado.

> **Privacidade:** o que você cola no ChatGPT é enviado aos servidores da OpenAI.
> Use apelidos, e evite nomes completos, endereços, informações de saúde e
> qualquer coisa que você não enviaria por e-mail. O aplicativo em si nunca envia
> nada a serviços de IA.

## 6. Outros dados

- **Palavras:** em **Dicionário**, com tipo (balbucio, vocalização, imitação,
  tentativa, palavra, expressão, frase), grau de confirmação, pronúncia, contexto
  e para quem foi dita. Também podem vir no JSON (`words`).
- **Medidas:** em **Crescimento**, com peso, comprimento/altura, perímetro
  cefálico, método de medição e tipo (consulta, em casa). Também no JSON (`growth`).
- **Pessoas:** em **Pessoas**, com relação, apelido, aniversário e foto. Os
  apelidos ajudam a reconhecer pessoas no registro rápido e nas importações.
- **Cartas para o futuro** e **Frases e histórias** têm telas próprias e também
  podem vir no JSON (`letters`, `stories`).

## 7. Depois de importar

- Faça um **backup criptografado** (`.uvbackup`).
- Use os **filtros** (busca sem acentos, categorias, pessoas, períodos, "primeiras
  vezes") para conferir o que foi importado.
- Memórias sem data aparecem nas linhas do tempo num grupo "sem data", e a
  frequência de registro dos gráficos não representa o desenvolvimento da criança.

## 8. Conferir que nada se perde (para quem desenvolve)

O teste `src/test/siteDataFile.test.ts` lê o `public/dados/vicente.json` atual,
grava no navegador e compara cada campo de cada memória, o perfil, as pessoas, as
medidas, o vocabulário e as relações, além de conferir que todas as idades são
calculadas e que reler o arquivo não muda nada. Ele roda no `npm test` e na CI, e
imprime só contagens. Os demais testes usam a estrutura fictícia
[`src/test/fixtures/estrutura-marcos.exemplo.json`](../src/test/fixtures/estrutura-marcos.exemplo.json).
