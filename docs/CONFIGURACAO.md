# Configuração e formatos de dados

Tudo o que é do concurso fica numa pasta de dados (`dados/`, ou `exemplo/` para testar). O build junta isso ao motor (`src/`) e gera o site em `dist/`.

```
dados/
  concurso.json            obrigatório
  cronograma.json          blocos de estudo
  itens.json               itens certo/errado por assunto
  discursivas.json         enunciados de discursiva (opcional)
  discursiva-modelo.json   prova modelo comentada (opcional)
  mapa-mental.json         mapa mental (opcional)
  normas/<id>.json         normas para leitura ativa (opcional)
```

O build valida os arquivos e para com uma mensagem clara quando falta algo.

## concurso.json

Só precisa conter o que muda em relação ao padrão (`PADROES` em `ferramentas/build.py`). Objetos são mesclados; listas são substituídas inteiras.

| Campo | Padrão | Para quê |
|---|---|---|
| `id` | `plano-estudos` | prefixo do armazenamento local; mude para cada concurso |
| `titulo`, `selo`, `subtitulo` | | cabeçalho do site |
| `concurso`, `cargo`, `banca` | `banca: Cebraspe` | entram nos textos e nos pedidos ao Claude |
| `inicio` | `null` | `"hoje"` ou `AAAA-MM-DD`; base das datas relativas |
| `dataProva` | | `AAAA-MM-DD` ou `"+N"` (N dias após `inicio`) |
| `provaResumo` | | linha sob a contagem regressiva |
| `buscaPlaceholder`, `rodape` | | textos da casca |
| `provas` | P1 40/peso 1/mín. 8 · P2 40/1/12 · P3 90/2/54 | provas objetivas: `id` (P1–P3), `nome` (começa com o id), `descricao`, `itens`, `peso`, `minimo` |
| `minimoObjetivas` | 78 | mínimo no conjunto das objetivas |
| `duracaoObjetivasMin` | 300 | duração do simulado das objetivas |
| `fontes` | QConcursos, TEC, Gran, Outro | origens das questões do dia |
| `bancoQuestoes` | `null` | `{"nome", "url"}` com `{q}` no lugar da busca |
| `pdfjsBase` | `null` (usa `vendor/`) | endereço do PDF.js em um CDN, terminado em `/`; com ele, o site publicado não precisa levar `dist/vendor` |
| `revisaoGeral` | `null` | dia da revisão geral (`AAAA-MM-DD` ou `"+N"`) |
| `reforcoMin` | 40 | minutos do bloco extra sugerido em Reforço |
| `tiposErro` | 5 tipos | classificação dos erros |
| `srs` | `{intervalos:[1,3,7,14,30,60], novosPorDia:20, extrasAtencao:10}` | repetição espaçada |
| `revisoesAssunto` | `[[1,"24h"],[7,"7d"],[14,"14d"],[30,"30d"]]` | revisões após concluir o assunto |
| `criterios` | `{dominado:0.8, atencao:0.6, amostra:20, pesoProprios:0.5}` | critérios de domínio |
| `feynman` | `{corte:6, revisoes:[3,7,10,14]}` | nota de corte e revisões espaçadas |
| `normas.intervalos` | `[1,3,7,15,30,45]` | fila de memorização das normas |
| `discursiva` | Q1 30 pts/30 linhas/k 6 · Q2 70/60/k 14 · mínimo 50 de 100 | `rotulo`, `max`, `minimo`, `turno`, `questoes` (1 e 2: `max`, `k`, `lines`, `nome`, `curto`, `tipo`, `descricao`), `modos` (fases do cronômetro), `provasReais` (`[{nome,url,nota}]`) |
| `simulados.distribuicao` | `null` (automática) | `{"P1": [["Matéria", nº de itens], ...], ...}` |
| `claude` | Sonnet 5.5, esforço médio | `modelo`, `esforco`, `rotulo`, `rotuloCurto`, `normasReferencia`, `nivel`, `paresNormas`, `conceitosVizinhos`, `jurisprudencia`, `doutrina` (textos que entram nos pedidos) |
| `urlSite` | | link do site publicado (usado pela verificação diária) |
| `notion.revisoes` | `r1→Rev 24h …` | nomes das caixas de revisão no Notion |
| `nuvem` | `null` (sem login) | `{"url", "chave", "dominioUsuarios"}`: endereço e chave **publicável** do projeto no Supabase, e o domínio que completa o nome de usuário (`<usuario>@<dominioUsuarios>`, só identificador). Liga a página de login com usuário e senha e grava os dados de cada pessoa no banco. |

## Várias provas no mesmo site

Dê uma `data` a cada item de `provas` (`AAAA-MM-DD`, ou `null` para prova sem data) e o site entra nesse modo. A contagem da tela inicial passa a mostrar a próxima prova e a lista das outras. Os ids continuam P1, P2 e P3, um por prova; o bloco diz a qual prova pertence pelo campo `prova` (`"P1 DPDF"`).

| Campo em `provas[]` | Para quê |
|---|---|
| `data` | data da prova ou `null` |
| `banca`, `descricao` | entram no texto e nos pedidos ao Claude |
| `simulado.formato` | `ME` (múltipla escolha) ou `CE` (certo ou errado) |
| `simulado.alternativas` | número de alternativas, só em `ME` |
| `simulado.desconto` | `false` quando o erro não desconta |
| `simulado.duracaoMin`, `simulado.minimoTotal`, `simulado.regra` | duração, corte total e texto com a regra do edital |
| `simulado.partes` | `[{id, peso, minimo, materias:[{m, n, fontes?, excluir?, temas?}]}]` |

Em `materias`: `n` é o número de itens; `fontes` lista as matérias do cronograma que alimentam aquela matéria; `excluir` tira os assuntos que contêm esse texto; `temas` substitui os tópicos por um texto livre. A soma de `n` precisa ser igual a `itens` da prova. O simulado de um dia segue a prova do bloco `Simulado` daquele dia.

Discursivas de formatos diferentes ficam em `discursiva.formatos`: `{"NOME": {rotulo, banca, max, minimo, minimos?, resumo, turno, questoes, modos}}`. As questões podem ser mais de duas (`"1"`, `"2"`, `"3"`, …), `modos` precisa de `full` e de um modo `qN` por questão, e `minimos` é `[{rot, qs, min}]` quando a prova tem mínimo por eixo. Em `discursivas.json`, cada prova ganha `formato` e os campos `q1`, `q2`, … correspondentes. Sem `caso`, a questão usa `txt` como texto de apoio (pode ser vazio).

## cronograma.json

Lista de blocos:

```json
{"data": "2027-03-01", "horario": "08:00–09:20", "prova": "P3 Específicos", "tipo": "Questões",
 "materia": "Direito Administrativo", "numero": 3, "subtema": "Atos administrativos", "chave": "DA03", "id": "a1b2c3d4e5f6"}
```

| Campo | Obrigatório | Observação |
|---|---|---|
| `data` ou `dia` | sim | `AAAA-MM-DD`, ou `dia` = nº de dias após `inicio` |
| `horario` | sim | `"HH:MM–HH:MM"` (com travessão) ou texto livre ("manhã") |
| `prova` | sim | começa com o id de uma prova (`P1`…) ou é `Discursiva`/`Revisão` |
| `provas` | não | em blocos de Questões, lista dos ids das provas que o assunto cobre (`["P2", "P3"]`): vira um marcador para cada uma e conta no filtro e no progresso "Por prova". Sem ela, vale `prova`, que segue decidindo o tempo planejado |
| `tipo` | sim | `Questões`, `Discursiva`, `Revisão`, `Simulado` |
| `titulo` | Questões: ou `materia`+`subtema` | Questões precisam do formato `Matéria NN – subtema` |
| `chave` | recomendado | código curto do assunto; se faltar, vem das iniciais da matéria + número |
| `discursiva` | em blocos Discursiva | número da prova em `discursivas.json` |
| `id` | recomendado | identificador estável do bloco; **sem ele, mudar data ou título apaga o progresso daquele bloco** |
| `notion`, `notionMateria` | só com verificação diária | ids das páginas no Notion |

Simulados: crie blocos `"tipo": "Simulado"`. Se no mesmo dia houver um bloco Discursiva, o simulado aponta para ele.

## itens.json

```json
{"DA03": [
  ["Afirmação para julgar.", true, "Certo. Motivação."],
  ["Outra afirmação.", false, "Errado. Onde está a troca.", 1],
  {"afirmacao": "…", "gabarito": "C", "motivacao": "…", "dificil": true}
]}
```

Gabarito: `true`/`false` ou `"C"`/`"E"`. O quarto elemento marca item difícil. Chaves que não existem no cronograma são ignoradas com aviso.

## discursivas.json

Lista de provas `{n, foco, q1, q2}`:
- `foco`: 1 ou 2, a questão indicada para aquela sessão.
- `q1`: `tema`, `txt` (texto motivador), `cmd` (comando), `asp` (`[{t, pts}]`), `esp` (`[{esperado, chaves:[...], erro}]`, um por aspecto), `normas` (`[...]`).
- `q2`: `tema`, `titulo`, `caso` (lista de parágrafos), `tabela` (`{tit, cols, rows}` ou `null`), `cmd`, `asp`, `esp`, `normas`.

A soma dos `pts` dos aspectos fica abaixo do máximo da questão; a diferença é "apresentação e estrutura textual".

## discursiva-modelo.json

`{q1, q2}` com os campos da discursiva mais `leitura` (`[[trecho do comando, o que pede]]`), `plano` (`[[bloco, linhas, o que entra]]`), `resp` (`[{txt, tag, feito, como, banca}]`) e `pontos` (`[[quesito, pontos, onde]]`). No texto: `==termo técnico==`, `++dado do caso++`, `~~conectivo~~`.

## mapa-mental.json

`{sobretitulo, titulo, destaque, lead, centro:[linha1, linha2], introducao, prefixoRamo, fonte, ramos}`. Cada ramo: `[rótulo curto, título, subtítulo, árvore]`; cada nó: `[texto, detalhe?, flags?, filhos?]`, com flags `h` (cai muito) e `p` (pegadinha). Até 8 ramos com cores próprias.

## normas/<id>.json

`{id, sig, tit, grupo, b: [[tipo, texto, meta?], ...]}` — tipo `h` (título/capítulo/seção) ou `p` (dispositivo); `meta.lv` = recuo (0 artigo … 3 item). Gere a partir de um `.txt` com:

```
python3 ferramentas/norma_txt_para_json.py lei.txt --id l9784 --sig "Lei nº 9.784/1999" --tit "Processo administrativo" --grupo "Direito Administrativo" --saida dados/normas
```

Use sempre o texto compilado da fonte oficial.
