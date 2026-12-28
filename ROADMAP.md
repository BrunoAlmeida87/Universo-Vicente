# Roadmap

O que vem depois da versão 1.0, em ordem de prioridade. Cada item respeita as
regras de privacidade do [AGENTS.md](AGENTS.md): nada sai do aparelho sem uma ação
explícita e informada, e nada de avaliações, rankings ou diagnósticos.

## Agora (para começar a usar)

1. **Publicar:** criar o branch `main`, torná-lo padrão, ativar o GitHub Pages
   (_Source: GitHub Actions_) e conferir o site publicado no celular e no
   computador (veja o README).
2. **Importar o arquivo de marcos** no cofre de um aparelho principal (**Backup e
   dados → Escolher arquivo**, veja o [guia de importação](docs/guia-importacao.md)),
   completar o que ficou "não informado" (importância, "primeira vez", tipo de
   origem, sexo para as curvas da OMS) e fazer o primeiro backup `.uvbackup`.
3. **Instalar no celular** (Adicionar à Tela de Início) e pedir armazenamento
   persistente em _Backup e dados_.

## Próximo

- **Lembrete de backup:** aviso discreto na tela inicial quando o último backup
  tiver mais de 30 dias ou houver muitas memórias novas desde ele.
- **Importação de fotos em lote:** escolher várias fotos e criar uma memória por
  dia (com a data de captura), revisando tudo antes de gravar.
- **Remover a localização de vídeos** (MP4/MOV) ao importar, sem recomprimir.
- **Testes automatizados no Firefox e no WebKit (Safari)** no Playwright.
- **Livro de memórias para impressão:** PDF com capa, capítulos por idade e fotos.

## Depois

- **Sincronização privada opcional:** um `StorageAdapter` remoto, com
  criptografia de ponta a ponta (o servidor guarda só dados cifrados), login da
  família e resolução de conflitos pelo `updatedAt`. Nunca no GitHub Pages e nunca
  com tokens no código do aplicativo.
- **Vários perfis** (irmãos) no mesmo cofre, com filtros e linhas do tempo por
  criança.
- **Compartilhar com familiares** memórias escolhidas (o campo
  `visibility: 'family'` já existe no modelo), para que comentem dos próprios
  aparelhos. Depende da sincronização privada.
- **Recorte de áudio** nas gravações (a gravação pelo microfone já existe).
- **Tabelas da OMS de 5 a 19 anos** (referência de crescimento), seguindo a mesma
  regra: somente dados oficiais, sem interpolação inventada.
- **Exportação para outros formatos de arquivo** (por exemplo, um livro em EPUB).

## Fora do escopo (por decisão)

- Análises automáticas por inteligência artificial dentro do aplicativo.
- Notas, metas, rankings ou comparações com outras crianças.
- Analytics, anúncios ou qualquer serviço de terceiros sem consentimento.
