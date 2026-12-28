# Guia de privacidade

O Universo Vicente guarda informações pessoais de uma criança. Por isso a
privacidade é uma decisão de arquitetura, não uma tela de senha. Este guia
explica o que fica onde, o que o aplicativo faz para proteger os dados e o que
continua sendo responsabilidade da família.

## Resumo

| O quê                                          | Onde fica                                                            | Quem vê                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Código do aplicativo                           | Repositório público e GitHub Pages                                   | Qualquer pessoa                                          |
| Dados de demonstração (fictícios)              | Embutidos no aplicativo publicado                                    | Qualquer pessoa                                          |
| Memórias reais, fotos, vídeos, medidas, cartas | Cofre criptografado no navegador de cada aparelho (IndexedDB)        | Somente quem tem a senha do cofre naquele aparelho       |
| Backups                                        | Arquivos que você baixa (`.uvbackup` criptografado ou `.zip` aberto) | Quem tiver o arquivo (e a senha, no caso do `.uvbackup`) |

**O GitHub Pages hospeda apenas o aplicativo e os dados fictícios.** Nenhuma
memória real é enviada para o GitHub, para o site publicado ou para qualquer
servidor.

## Dois espaços que nunca se misturam

- **Demonstração** (`universo-vicente-demo`): banco separado, sem criptografia,
  com mais de 90 memórias fictícias de uma criança inventada. Pode ser recarregado
  ou removido em _Configurações → Demonstração e cofre_. A data de nascimento da
  demonstração é calculada a partir do dia de hoje; não é uma data real.
- **Cofre privado** (`universo-vicente-private`): onde ficam os dados reais. Todo
  registro e todo arquivo de mídia são criptografados antes de serem gravados.

Importar dados reais no espaço de demonstração exige confirmação, com o aviso de
que ele não é criptografado. Importar um arquivo de demonstração no cofre mostra
um aviso antes de gravar. Os itens fictícios ficam marcados com `isDemo: true`.

## Como o cofre funciona

- Criptografia pela **Web Crypto API** nativa do navegador (sem biblioteca própria).
- A senha passa por **PBKDF2-SHA-256 com 600.000 iterações** e um sal aleatório de
  16 bytes, gerando uma chave que "embrulha" a chave de dados.
- A chave de dados é **AES-GCM de 256 bits**, com IV aleatório de 12 bytes por
  registro. AES-GCM é autenticado: um registro alterado não é aceito.
- Trocar a senha re-embrulha a chave de dados, sem recriptografar tudo.
- A senha e as chaves nunca saem do aparelho. A chave de dados fica na memória
  como **não exportável** enquanto o cofre está aberto.

Os identificadores dos registros (ex.: `ev-…`) ficam visíveis no banco local, mas
o conteúdo, inclusive datas, nomes, textos e mídias, não. Os rascunhos do
formulário são gravados no mesmo cofre e também ficam criptografados.

### Bloqueio automático

Em _Configurações → Privacidade e segurança_:

- **Bloqueio automático** após 1, 5, 10, 15, 30 ou 60 minutos sem uso, ou somente
  ao fechar o aplicativo. A chave fica só na memória: fechar a aba ou o aplicativo
  bloqueia o cofre (exceto com a opção abaixo).
- **Bloquear agora**, também disponível no botão de cadeado do menu.
- **Manter desbloqueado neste aparelho** (opcional, na tela de desbloqueio): guarda
  a chave de dados como chave não exportável do próprio navegador, para abrir sem
  senha. Use somente em um aparelho só seu, protegido por bloqueio de tela. Isso
  desativa o bloqueio automático e pode ser desfeito em _Configurações_.

### Perda da senha

> **Não existe recuperação de senha.** Sem a senha, nem o aplicativo, nem o
> desenvolvedor, nem o GitHub conseguem abrir o cofre ou um backup `.uvbackup`.

Por isso:

1. Guarde a senha num gerenciador de senhas ou em papel, em local seguro.
2. A "dica da senha" fica visível na tela de desbloqueio. Nunca escreva a senha nela.
3. Faça backups regulares (veja o [guia de backup](guia-backup.md)).
4. Limpar os dados do navegador, desinstalar o aplicativo ou usar uma janela
   anônima apaga o cofre daquele aparelho. Sem backup, os dados se perdem.

## O que o site publicado nunca contém

Verificado automaticamente a cada build (`npm run check:privacy`, também
executado pelo `npm run build` e pela CI):

- nome completo real, data de nascimento real, fotos ou vídeos pessoais,
  informações médicas, endereços, coordenadas privadas ou relatos reais;
- arquivos de mídia fora da lista permitida (ícones do app e dois vídeos
  abstratos da demonstração);
- pastas `private/`, `dados-privados/` ou `backups/`, e arquivos de backup;
- tokens do GitHub, chaves privadas e outras credenciais.

Para impedir que um dado real específico vaze por engano, crie na raiz do
projeto um arquivo **`.private-patterns`** (ignorado pelo Git), com um padrão por
linha. Por exemplo, o nome completo real ou a data de nascimento real nos
formatos que você usa. O build falha se algum deles aparecer em `dist/`.

```text
# .private-patterns — nunca versionado
Nome Completo Real
2025-01-31
31/01/2025
```

O `.gitignore` também protege `private/`, `dados-privados/`, `backups/`,
`*.uvbackup` e os arquivos de dados exportados (`universo-vicente-*.json`).

## Sem rastreadores e sem terceiros

- Nenhum analytics, pixel, fonte remota, CDN ou script de terceiros. As fontes
  (Fraunces e Manrope) vêm empacotadas com o aplicativo.
- O build publica uma **Content Security Policy**: scripts e conexões somente da
  própria origem (`connect-src 'self' blob: data:`, endereços locais usados para
  ler fotos do próprio aparelho ao exportar imagens).
- A única exceção prevista são as imagens de ruas do **OpenStreetMap** no mapa,
  e só depois de consentimento explícito (veja abaixo).
- Um teste automatizado (`src/test/privacy.test.ts`) falha se aparecer no código
  qualquer serviço de analytics, endereço externo novo ou credencial.

## Localização

- Coordenadas são opcionais em cada memória e ficam no cofre.
- O **mapa funciona offline** com um contorno dos países empacotado no app. Por
  padrão, nenhuma conexão é feita.
- **Ruas do OpenStreetMap** só aparecem quando você ativa "Ativar ruas" no mapa ou
  em _Configurações_. A confirmação explica o que acontece: o navegador baixa
  imagens de `tile.openstreetmap.org`, que recebe as regiões e zooms visualizados
  e o seu endereço IP. **Suas memórias, nomes e coordenadas não são enviados**; as
  marcações são desenhadas localmente por cima das imagens. É possível voltar ao
  modo offline a qualquer momento.

## Fotos, vídeos e metadados

- Ao adicionar uma foto, o aplicativo lê a data em que ela foi tirada (para sugerir
  a data da memória) e **remove todos os metadados, inclusive a localização GPS**:
  a foto é recomprimida, ou, com a compressão desligada, os blocos de metadados
  JPEG/PNG são retirados. Outros formatos são convertidos para JPEG.
- **Vídeos são guardados como foram gravados.** Alguns celulares incluem a
  localização no arquivo de vídeo; o aplicativo avisa sobre isso ao adicionar.
  Se isso importar, remova a localização no celular antes de importar.
- Imagens exportadas (retrospectiva, PNG de gráficos) são geradas do zero e não
  têm metadados de localização.

## Modo discreto

_Configurações → Privacidade e segurança → Modo discreto_ desfoca fotos, vídeos,
nome completo, data de nascimento e locais até você passar o mouse ou tocar. É
útil ao mostrar o aplicativo em público. A retrospectiva exportada usa apenas o
nome de exibição (ex.: "Vicente"), nunca o nome completo nem a data de nascimento.

## Interpretações e saúde

- O aplicativo **não cria notas, rankings, diagnósticos ou avaliações** sobre a
  criança. Os gráficos lembram que frequência de registro não é desenvolvimento.
- Fatos (`description`), o relato original (`originalReport`), as palavras dos pais
  (`parentNotes`) e interpretações (`developmentNotes`) ficam em campos separados.
- O registro rápido em texto livre gera **sugestões editáveis**, sem inteligência
  artificial externa. Nada é salvo sem revisão.
- As curvas de crescimento usam somente as tabelas oficiais da OMS. Sem elas, o
  gráfico mostra apenas as medidas e um aviso. Percentis não são diagnóstico.

## Sincronização entre aparelhos

**Os dados não são sincronizados automaticamente.** Cada aparelho tem o seu cofre.
Para levar os dados de um aparelho para outro, exporte um backup `.uvbackup` e
restaure-o no outro aparelho (escolhendo _Mesclar_ ou _Substituir_).

A camada de persistência é uma interface (`StorageAdapter`, em
`src/services/storage/types.ts`). Um serviço privado e autenticado da família
pode ser adicionado no futuro implementando essa interface, sem alterar as
páginas. Ele nunca deve ser o GitHub Pages, e nenhum token deve ficar no código
do aplicativo.

## Limites (o que o aplicativo não protege)

- Um aparelho já desbloqueado e com o cofre aberto dá acesso aos dados.
- Extensões maliciosas do navegador ou um aparelho comprometido podem ler o que
  aparece na tela.
- Backups `.zip` abertos, PDFs, CSVs e JSONs exportados **não são criptografados**.
  Prefira o `.uvbackup` e guarde os demais arquivos com cuidado.
- Ao compartilhar uma imagem da retrospectiva, quem recebe vê o que está nela.
