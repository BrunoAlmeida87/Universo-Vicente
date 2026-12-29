# Guia de backup e restauração

Os dados do Vicente vêm do arquivo publicado com o site (`public/dados/vicente.json`)
e não se perdem com o aparelho. Mas o que é **criado ou editado no aplicativo**
(memórias novas, correções, fotos, vídeos, áudios, cartas) fica **somente no
navegador** onde foi feito, sem sincronização. O backup protege esse trabalho contra a
perda do aparelho, a limpeza do navegador ou uma reinstalação, e é a forma de levá-lo
para outro aparelho.

Tudo fica em **Backup e dados** (menu lateral, ou `#/dados`).

## Tipos de arquivo

| Arquivo     | Conteúdo                                                             | Criptografado   | Para quê                                               |
| ----------- | -------------------------------------------------------------------- | --------------- | ------------------------------------------------------ |
| `.uvbackup` | Backup completo: dados e todas as mídias                             | **Sim** (senha) | **Recomendado** para guardar e para trocar de aparelho |
| `.zip`      | Backup completo: `universo-vicente.json`, `manifest.json` e `media/` | Não             | Inspecionar os dados ou guardar num local já protegido |
| `.json`     | Dados no formato versionado do app, sem mídias                       | Não             | Editar fora do app, integrar com outras ferramentas    |
| `.csv`      | Memórias em planilha, sem mídias                                     | Não             | Planilhas (Excel, Google Planilhas, LibreOffice)       |
| `.pdf`      | Relatório para leitura e impressão                                   | Não             | Imprimir ou arquivar                                   |

O backup completo inclui memórias, pessoas, categorias, palavras, medidas,
cartas, frases e histórias, ligações da árvore, filtros salvos, o perfil e todas
as fotos, vídeos e áudios (com as miniaturas).

## Fazer um backup com senha

1. Abra **Backup e dados → Backup completo → Criar backup com senha**.
2. Escolha uma senha para o arquivo e confirme.
3. Marque "Entendo que sem esta senha o backup não pode ser recuperado".
4. O navegador baixa um arquivo `universo-vicente-backup-AAAA-MM-DD.uvbackup`
   (no espaço de demonstração, `universo-vicente-demo-backup-…`).
5. Guarde cópias em **pelo menos dois lugares diferentes**: por exemplo, um
   serviço de nuvem seu e um HD externo ou pendrive.

Detalhes técnicos: o ZIP do backup é cifrado com AES-256-GCM, e a chave é derivada
da senha com PBKDF2-SHA-256 (600.000 iterações, sal aleatório). Sem a senha, o
arquivo não pode ser aberto.

> **Sem a senha do backup, não há como recuperar o conteúdo.** Guarde-a num
> gerenciador de senhas.

### Com que frequência

- Depois de cada sessão grande de registros (ex.: importar fotos de um mês).
- Pelo menos uma vez por mês. O painel de **Backup e dados** mostra a data do
  último backup e o histórico dos backups feitos neste aparelho.
- Antes de limpar o navegador, trocar de celular ou reinstalar o sistema.

## Restaurar ou importar

1. Abra **Backup e dados → Restaurar ou importar**.
2. Arraste o arquivo ou clique em **Escolher arquivo**. São aceitos `.uvbackup`,
   `.zip`, `.json` e `.csv`.
3. Para `.uvbackup`, digite a senha do backup. Senha errada não altera nada.
4. Revise a prévia antes de gravar. Ela mostra:
   - quantos itens de cada tipo são **novos**, **atualizados** ou **iguais**;
   - **prováveis duplicados**: memórias novas com a mesma data e o mesmo título
     de uma já existente (por padrão, são ignorados);
   - **registros inválidos**, com o motivo de cada um (são ignorados, o resto é
     importado);
   - pessoas e categorias que serão criadas;
   - avisos: arquivo alterado ou corrompido (soma de verificação SHA-256 do
     manifesto), mídias ausentes, versão do formato, dados de demonstração.
5. Escolha o modo:
   - **Mesclar com o que já existe**: adiciona o que é novo e atualiza registros
     com o mesmo identificador. A versão editada mais recentemente prevalece.
     **Nada é apagado.** Opcionalmente, use também o perfil do arquivo.
   - **Substituir tudo**: apaga o espaço atual e restaura exatamente o conteúdo do
     backup. Pede confirmação. Se o arquivo não parecer um backup completo, o
     aplicativo avisa que o que não estiver nele será apagado.
6. Confirme. A importação fica registrada no histórico, e cada memória importada
   recebe uma entrada `imported` no seu histórico de alterações.

### Levar os dados para outro aparelho

1. No aparelho antigo: crie um backup `.uvbackup`.
2. Transfira o arquivo (nuvem, cabo, AirDrop, e-mail para você mesmo).
3. No aparelho novo: abra o aplicativo (os dados do site já aparecem) e restaure o
   backup em **Backup e dados → Escolher arquivo**, com **Mesclar**.

Os dois aparelhos não ficam sincronizados: o que for registrado depois em um
deles precisa de um novo backup para chegar ao outro. Se a família registra em
dois aparelhos, combine qual é o "principal" e use **Mesclar** periodicamente.

## Versões do formato

Todo arquivo de dados tem `format: "universo-vicente"` e `schemaVersion`. Arquivos
de versões antigas são migrados automaticamente na importação
(`src/domain/migrations.ts`). Um arquivo criado por uma versão **mais nova** do
aplicativo é recusado com uma mensagem, sem gravar nada: atualize o aplicativo
(recarregue a página) e tente de novo.

## Lixeira

Excluir uma memória, pessoa, palavra, medida, carta ou história a move para a
**lixeira** (em **Backup e dados**), com opção de desfazer na hora. Na lixeira é
possível restaurar qualquer item, apagar uma memória definitivamente (com as suas
mídias) ou **Esvaziar** a lixeira inteira. Itens na lixeira também vão para o
backup.

## Espaço de armazenamento

**Backup e dados → Armazenamento do navegador** mostra quanto o aplicativo ocupa e
permite:

- **Pedir armazenamento persistente**, para que o navegador não apague os dados
  quando o aparelho estiver com pouco espaço (recomendado; alguns navegadores
  decidem sozinhos se concedem);
- **Limpar mídias órfãs**: remove arquivos que não pertencem mais a nenhum registro.

## Dicas de segurança

- Prefira sempre o `.uvbackup`. ZIP, JSON, CSV e PDF são legíveis por qualquer
  pessoa que tiver o arquivo.
- Não envie backups para o repositório do GitHub. As pastas `backups/`,
  `private/` e `dados-privados/` e os arquivos `*.uvbackup` são ignorados pelo Git,
  e o build falha se algum deles aparecer no site publicado.
- Teste a restauração de vez em quando: abra o backup em outro navegador ou
  aparelho e confira os dados.
