# Tabelas oficiais da OMS

`who-growth-standards.json` contém as tabelas LMS diárias (0 a 1826 dias) dos
**Padrões de Crescimento Infantil da Organização Mundial da Saúde (2006)** para:

| Chave  | Indicador                                                        | Arquivo de origem |
| ------ | ---------------------------------------------------------------- | ----------------- |
| `wfa`  | Peso por idade                                                   | `weianthro.txt`   |
| `lhfa` | Comprimento (deitado, até 730 dias) / altura (em pé) por idade   | `lenanthro.txt`   |
| `hcfa` | Perímetro cefálico por idade                                     | `hcanthro.txt`    |
| `bfa`  | IMC por idade                                                    | `bmianthro.txt`   |

- **Fonte:** repositório oficial da OMS
  [`WorldHealthOrganization/anthro`](https://github.com/WorldHealthOrganization/anthro),
  pasta `data-raw/growthstandards`, commit `b776d8a12b1c97369c748b561159fd2ec4f4db58`.
- **Referência:** <https://www.who.int/tools/child-growth-standards>
- **Licença:** as tabelas são distribuídas pela OMS no pacote `anthro` sob GPL-3;
  © World Health Organization.

Os valores não foram alterados: `scripts/fetch-who-data.mjs` apenas reorganiza as
colunas L, M e S por indicador, sexo e idade. Para regenerar:

```bash
npm run who:fetch                      # baixa do GitHub (commit fixo)
npm run who:fetch -- --from <pasta>    # a partir de uma cópia local
```

Se este arquivo for removido, o aplicativo continua funcionando e a tela de
Crescimento desativa as curvas com um aviso — nenhuma curva é inventada.

`src/lib/growth.test.ts` confere os valores calculados com as tabelas impressas
publicadas pela OMS (por exemplo, peso ao nascer de meninos: −2 DP 2,5 kg,
mediana 3,3 kg, +2 DP 4,4 kg).
