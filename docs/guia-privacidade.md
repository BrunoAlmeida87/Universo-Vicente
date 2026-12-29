# Guia de privacidade

O Universo Vicente guarda informações pessoais de uma criança. Este guia explica o
que fica onde, quem vê o quê e o que o aplicativo faz (e não faz) com os dados.

## Decisão atual: os dados do Vicente abertos no site

Por decisão da família, o site abre direto com os dados do Vicente, sem senha. Eles
vêm do arquivo [`public/dados/vicente.json`](../public/dados/vicente.json), publicado
junto com o aplicativo no GitHub Pages.

| O quê                                                             | Onde fica                                                        | Quem vê                                          |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------ |
| Código do aplicativo e dados fictícios da demonstração            | Repositório público e GitHub Pages                               | Qualquer pessoa                                  |
| Dados do Vicente (perfil, memórias, pessoas, medidas, palavras)   | `public/dados/vicente.json`, no repositório público e no site    | Qualquer pessoa com o link                       |
| O que é criado ou editado no aplicativo, inclusive fotos e vídeos | Navegador de cada aparelho (IndexedDB, sem senha)                | Quem usa aquele navegador                        |
| Backups                                                           | Arquivos que você baixa (`.zip` aberto ou `.uvbackup` com senha) | Quem tiver o arquivo (e a senha, no `.uvbackup`) |

Consequências que vale ter em mente:

- **Qualquer pessoa com o link** vê a data de nascimento, os nomes da família, os
  relatos e as medidas do arquivo.
- O site pede aos buscadores que **não o indexem** (`noindex, nofollow, noarchive`).
  Isso evita que ele apareça no Google, mas não impede o acesso de quem tem o link.
- O repositório é público: o arquivo de dados **fica no histórico do Git**. Apagá-lo
  depois tira os dados do site, mas não do histórico; para isso seria preciso
  reescrever o histórico do repositório (ou apagá-lo e criar outro).
- **Fotos, vídeos e áudios não são publicados.** Os que você adiciona no aplicativo
  ficam no navegador do aparelho e nos backups.

## Como os dados chegam ao navegador

1. Na primeira visita, o aplicativo lê `dados/vicente.json` e copia tudo para o
   navegador.
2. A cada nova abertura, confere se o arquivo mudou. Se mudou, entra como uma
   importação incremental pelo `id`: registros novos são acrescentados, os que
   mudaram no arquivo são atualizados, e o que foi editado naquele navegador é
   mantido. Nada é apagado.
3. Sem conexão, o aplicativo abre com os dados já guardados no navegador.

Em **Backup e dados → Dados do site** dá para buscar atualizações na hora, baixar os
dados em JSON e descartar as edições daquele navegador (voltando à versão do
arquivo). Para atualizar os dados para todos, veja o
[guia de importação](guia-importacao.md#atualizar-os-dados-do-site).

## Demonstração

A demonstração (_Configurações → Demonstração_) usa uma criança inventada, num banco
separado (`universo-vicente-demo`). Os itens fictícios ficam marcados com
`isDemo: true` e nunca se misturam com os dados do Vicente. Importar dados reais na
demonstração pede confirmação.

## Cofre criptografado (fora da interface)

O aplicativo tem um cofre local criptografado (AES-GCM de 256 bits, com a chave
protegida por PBKDF2-SHA-256 e 600.000 iterações), que não aparece mais na
interface por decisão da família. O código continua no projeto e testado
(`src/services/storage/spaces.ts`, `src/services/crypto/`), para o caso de a família
querer voltar a guardar dados com senha.

## O que o build verifica

A cada build (`npm run check:privacy`, também executado pelo `npm run build` e pela
CI), o site publicado é recusado se tiver:

- arquivos de mídia fora da lista permitida (ícones do app e dois vídeos abstratos
  da demonstração), ou seja, nenhuma foto, vídeo ou áudio pessoal;
- pastas `private/`, `dados-privados/` ou `backups/`, e arquivos de backup;
- tokens do GitHub, chaves privadas e outras credenciais;
- trechos listados num arquivo local `.private-patterns` (ignorado pelo Git), se ele
  existir.

Os testes (`src/test/privacy.test.ts`) também conferem que a pasta pública só tem
ícones, os vídeos da demonstração e `dados/vicente.json`, e que o `noindex` continua
no `index.html`.

## Sem rastreadores e sem terceiros

- Nenhum analytics, pixel, fonte remota, CDN ou script de terceiros. As fontes
  (Fraunces e Manrope) vêm empacotadas com o aplicativo.
- O build publica uma **Content Security Policy**: scripts e conexões somente da
  própria origem.
- A única exceção prevista são as imagens de ruas do **OpenStreetMap** no mapa, e só
  depois de consentimento explícito: o navegador baixa imagens de
  `tile.openstreetmap.org`, que recebe as regiões visualizadas e o endereço IP, nunca
  as memórias, os nomes ou as coordenadas. Por padrão, o mapa usa um contorno
  offline, sem nenhuma conexão.

## Fotos, vídeos e metadados

- Ao adicionar uma foto, o aplicativo lê a data em que ela foi tirada (para sugerir a
  data da memória) e **remove todos os metadados, inclusive a localização GPS**.
- **Vídeos são guardados como foram gravados.** Alguns celulares incluem a localização
  no arquivo de vídeo; o aplicativo avisa sobre isso ao adicionar.
- Imagens exportadas (retrospectiva, PNG de gráficos) são geradas do zero e não têm
  metadados de localização.

## Modo discreto

_Configurações → Privacidade → Modo discreto_ desfoca fotos, vídeos, nome completo,
data de nascimento e locais até você passar o mouse ou tocar. É útil ao mostrar o
aplicativo em público.

## Interpretações e saúde

- O aplicativo **não cria notas, rankings, diagnósticos ou avaliações** sobre a
  criança. Os gráficos lembram que frequência de registro não é desenvolvimento.
- Fatos, relato original, palavras dos pais e interpretações ficam em campos
  separados.
- O registro rápido em texto livre gera **sugestões editáveis**, sem inteligência
  artificial externa. Nada é salvo sem revisão.
- As curvas de crescimento usam somente as tabelas oficiais da OMS. Percentis não são
  diagnóstico.

## Sincronização entre aparelhos

**Edições não são sincronizadas.** O arquivo de dados do site é igual para todos; o
que cada pessoa cria ou edita fica no navegador dela. Para levar edições e fotos a
outro aparelho, restaure um backup nele. Para que uma edição apareça para todos,
atualize o arquivo de dados do site.
