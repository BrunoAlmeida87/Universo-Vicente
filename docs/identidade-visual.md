# Identidade visual

Uma linguagem editorial e calma: papel creme, azul-noite, tons terrosos e pastel,
com estrelas, constelações e planetas como motivo, sem cara de painel genérico e
sem estética infantil.

## Paleta da marca

| Token        | Cor       | Uso                                           |
| ------------ | --------- | --------------------------------------------- |
| `cream`      | `#FAF8F3` | Fundo do tema claro                           |
| `paper`      | `#FFFDF9` | Superfícies (cartões) no tema claro           |
| `navy`       | `#243B53` | Texto principal, ações primárias, céu noturno |
| `night`      | `#0E1726` | Fundo do tema escuro e das telas de cofre     |
| `sky`        | `#A8C8E8` | Linguagem, céu, informação                    |
| `sage`       | `#A8C5AD` | Crescimento, sucesso, natureza                |
| `terracotta` | `#DF9678` | Calor, ênfase, alertas suaves                 |
| `honey`      | `#F2CE78` | Primeiras vezes, estrelas, destaque dourado   |
| `lilac`      | `#B8A6D9` | Histórias, sonho, memórias afetivas           |
| `rose`       | `#E5B5B5` | Afeto, família                                |

Cada cor pastel tem uma variante **`-deep`** (`sky-deep #2F5F8F`,
`sage-deep #3F6B4A`, `terracotta-deep #A4502F`, `honey-deep #8A6410`,
`lilac-deep #5F4B96`, `rose-deep #9C4F55`) para texto e ícones sobre fundos claros,
com contraste AA.

### Tokens semânticos

Os componentes usam tokens que mudam com o tema (definidos em
`src/styles/index.css`): `bg`, `surface`, `surface-2`, `surface-3`, `line`,
`line-strong`, `ink`, `ink-soft`, `ink-faint`, `accent`, `accent-ink`, `gold`,
`gold-ink` e `focus`.

| Token       | Claro     | Escuro    |
| ----------- | --------- | --------- |
| `bg`        | `#FAF8F3` | `#0D1625` |
| `surface`   | `#FFFDF9` | `#142135` |
| `ink`       | `#243B53` | `#F3EFE6` |
| `ink-soft`  | `#4A5D71` | `#C9D0DB` |
| `ink-faint` | `#5F6F82` | `#9AA6B8` |
| `accent`    | `#243B53` | `#F2CE78` |

O tema escuro é **desenhado**, não invertido: céu noturno com o dourado como
acento. O modo pode seguir o sistema ou ser fixado em _Configurações → Aparência_.

Texto de erro usa `text-terracotta-deep dark:text-terracotta`. Não existem os
tokens `lavender`, `canvas` ou `danger`. `cn()` (em `src/lib/cn.ts`) apenas
concatena classes: não resolve conflitos do Tailwind.

## Tipografia

- **Títulos:** Fraunces (variável), serifada editorial, em `font-display`.
- **Texto:** Manrope (variável), sem serifa moderna, em `font-sans`.
- As duas são empacotadas com o aplicativo (`@fontsource-variable`). Nenhuma fonte
  é carregada de servidores externos.
- Números em tabelas e contadores usam `tabular-nums`.

## Motivos

- Estrelas, constelações e planetas: ilustrações em `src/components/illustrations/`
  e estados vazios (`EmptyState` com `telescope`, `moon`, `planet`, `book`,
  `letter`, `map`, `words`, `growth`).
- Cada categoria tem uma cor, um ícone Lucide e uma constelação.
- Emojis não fazem parte da interface.

## Movimento

- Micro-interações com Motion: entradas suaves, realce ao passar o mouse,
  transições entre visualizações.
- **Redução de movimento:** segue a preferência do sistema ou a escolha em
  _Configurações → Aparência_. Com movimento reduzido, animações e transições são
  desligadas (há teste de ponta a ponta para isso).

## Componentes

`src/components/ui/` reúne os primitivos: `Button` (variantes `primary`,
`secondary`, `ghost`, `danger`, `subtle`, `gold`), `IconButton` (sempre com
`label` acessível), `Card`, `Field`, `Input`, `Select`, `Switch`, `Segmented`,
`Modal`, `Disclosure`, `confirmDialog(...)` e `toast(...)`.

Regras:

- Todo botão faz algo. Ações indisponíveis aparecem desativadas.
- Exclusões pedem confirmação ou oferecem "Desfazer".
- Foco sempre visível (`focus`). Botões e campos padrão têm 40–44 px de altura.

## Gráficos

As cores das categorias identificam categorias no aplicativo, mas várias são
próximas demais para separar séries num gráfico. Os gráficos usam uma paleta
própria, derivada da marca e **validada** para daltonismo e contraste
(`src/features/dashboard/chartTheme.ts`).

### Séries (categórica)

| Ordem  | Claro (sobre `#FFFDF9`) | Escuro (sobre `#142135`) |
| ------ | ----------------------- | ------------------------ |
| 1      | `#2F72B8`               | `#5B9BE0`                |
| 2      | `#DC6B3C`               | `#DE7440`                |
| 3      | `#1F9E7A`               | `#2DB58E`                |
| 4      | `#C48A0A`               | `#BE8A18`                |
| 5      | `#7A5CC8`               | `#A08BEA`                |
| 6      | `#D9578A`               | `#DC6896`                |
| Outras | cinza                   | cinza                    |

Resultado do validador (faixa de luminosidade, croma mínimo, separação para
daltonismo entre vizinhas, distinção em visão normal, contraste):

| Verificação                | Claro                          | Escuro                           |
| -------------------------- | ------------------------------ | -------------------------------- |
| Faixa de luminosidade      | PASS (L 0,43–0,78)             | PASS (L 0,48–0,70)               |
| Croma mínimo               | PASS (≥ 0,10)                  | PASS (≥ 0,10)                    |
| Separação para daltonismo  | PASS (pior ΔE 9,3, protanopia) | PASS (pior ΔE 9,8, deuteranopia) |
| Distinção em visão normal  | PASS (pior ΔE 18,9)            | PASS (pior ΔE 15,7)              |
| Contraste com a superfície | **WARN**: `#C48A0A` com 2,96:1 | PASS (todas ≥ 3:1)               |

O aviso do tema claro é compensado como a regra exige: todo gráfico tem **legenda
com nome** e **visão em tabela** (botão "Ver tabela"), então nenhum valor depende
só da cor.

Regras de uso:

- No máximo **6 séries com nome**; o restante vira "Outras", em cinza.
- **A cor segue a categoria, não a posição**: a ordem é definida pelo total geral,
  não pelo recorte filtrado. Filtrar não repinta as séries (`useCategorySlots`).
- Um único eixo vertical. Nunca dois eixos com escalas diferentes.
- Texto (valores, rótulos, legendas) usa os tokens de texto, nunca a cor da série.
- Todo gráfico tem visão em tabela e exportação PNG e CSV (`ChartCard`).

### Mapa de calor (sequencial)

Um único matiz, do claro ao escuro: no tema claro `#94B4DC → #22446F`; no escuro
`#30548A → #B6D0EC` (claro = mais registros). As duas rampas passam nas
verificações de ordem (luminosidade monotônica, passos ≥ 0,06, matiz único).
Dias sem registro usam um neutro próprio (`#EFEAE0` no claro, `#1F3049` no escuro),
nunca a primeira cor da rampa.

### Sem pontuação

Gráficos mostram **frequência de registro**, e o painel lembra que isso não mede
desenvolvimento. Não há notas, rankings, metas ou comparações com outras crianças.
A única referência externa são as curvas oficiais da OMS no Crescimento,
apresentadas como referência populacional, sem diagnóstico.

## Acessibilidade

- Contraste AA verificado com axe em todas as 20 telas, nos temas claro e escuro
  (`tests/e2e/a11y.spec.ts`).
- Navegação completa por teclado: "Pular para o conteúdo", `Esc` fecha diálogos,
  setas na linha do tempo horizontal, no livro e na retrospectiva.
- Nenhuma informação apenas por cor: categorias têm nome e ícone, séries têm
  legenda e tabela.
- Layout testado em 360×800, 390×844, 412×915, 768×1024, 1366×768, 1920×1080,
  2560×1440 e 3840×2160, sem rolagem horizontal.
