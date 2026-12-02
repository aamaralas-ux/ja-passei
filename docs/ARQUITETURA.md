# Arquitetura

Um site de uma página só, sem servidor próprio. Roda de três jeitos: como **artifact do Claude** (banco na nuvem e acesso ao Claude), publicado num endereço próprio com **login com nome de usuário e senha e banco no Supabase** (bloco `nuvem` em `concurso.json`), ou em qualquer navegador, guardando o progresso só naquele aparelho.

## Peças

```
src/shell.html     casca: cabeçalho, menu lateral, pesquisa, rodapé (marcadores {{...}} preenchidos pelo build)
src/estilos.css    todo o visual; tokens de cor em :root, com tema escuro automático e manual
src/app.js         o motor (lógica, telas, rotas, Claude)
src/nuvem.js       portão do login: página de login com usuário e senha, autorização, banco no Supabase e menu da conta
src/assistente.js  primeiro acesso: perguntas em abas, edital, conferência, ampulheta e resumo
src/aprendizagem.js  motor da aprendizagem ativa: revisões 3D por questão, Caderno de Erros, domínio, fila da Fonte e indicadores (testado em Node)
src/estudo.js      telas da aprendizagem ativa (Busca, revisões, Fonte, Caderno de Erros, resumos, Evolução, Configurações e ritual); entra no motor no lugar de /*{{ESTUDO}}*/
src/edital.js      leitura do edital sem IA: acha o cargo e lista matérias e assuntos (testado em Node)
src/cronograma-pessoal.js  cronograma de cada pessoa a partir das respostas (testado em Node)
src/mapa.js        renderizador do mapa mental
vendor/pdfjs/      PDF.js 3.11.174 (Apache-2.0), para ler PDFs de questões
vendor/supabase/   supabase-js 2.118.0 (MIT), carregado só quando há login
supabase/          migrações do banco, verificação das regras de acesso (testes/rls.sql) e a função contas
ferramentas/       build e conversor de normas
```

O build (`ferramentas/build.py`) mescla `concurso.json` com os padrões, valida os dados e escreve:

```
dist/index.html          casca + estilos + três scripts: dados (CFG, SCHED, CARDS, PROVAS, EXEMPLO, LEI_IDX, MAPA);
                         app.js + mapa.js guardados como texto (#jpApp); e nuvem.js, que decide quando o app roda
dist/normas/<id>.json    normas, carregadas sob demanda
dist/vendor/             PDF.js e, com login, supabase.js
dist/estado-mapa.json    só com Notion: mapa de ids para a verificação diária
```

## Dados que o motor recebe

| Constante | Origem | Forma |
|---|---|---|
| `CFG` | concurso.json + padrões | objeto |
| `SCHED` | cronograma.json | `[id, data, horario, prova, tipo, titulo, chave, nº discursiva]` |
| `CARDS` | itens.json | `{chave: [[afirmação, 1/0, motivação, difícil?]]}` |
| `PROVAS`/`DISC` | discursivas.json | lista / por número |
| `EXEMPLO` | discursiva-modelo.json | objeto ou `null` |
| `LEI_IDX` | normas/*.json | índice (id, sigla, título, grupo, nº de blocos) |
| `MAPA` | mapa-mental.json | objeto ou `null` |

## Estado salvo

Tudo o que você faz fica em `S`, dividido em partes. Cada parte é um documento `estado/<parte>` no banco do artifact (e uma cópia no `localStorage`). Gravação com atraso curto, um documento por parte, e atualização ao vivo entre aparelhos.

| Parte | Conteúdo |
|---|---|
| `aulas` | por bloco: data de conclusão `c`, questões `q`, acertos `a`, revisões feitas `r1`, `r7`, `r14`, `r30` |
| `cards` | por item: respostas, acertos, último resultado, caixa, próxima data, certeza por nível, tipo de erro |
| `gen` | itens criados pelo Claude |
| `disc` | notas das discursivas (Q1 e Q2), correções |
| `hist` | retrato diário (base dos gráficos) |
| `ext` | questões do dia por matéria |
| `fey` | treinos de Feynman e revisões espaçadas |
| `leianot`, `leimem` | grifos/contextos/explicações das normas e fila de memorização |
| `simres` | resultados dos simulados |
| `qidx`, `pq` | índice das explicações salvas e PDFs de questões |
| `caderno` | fila de erros para o Caderno de Erros |
| `notas` | caderno de anotações: índice das fichas, rodada de revisão por prova e data do último backup |
| `rel` | **só leitura no site**: relatório do dia, ids já enviados ao Notion (escrito pela verificação diária) |

| `drasc` | rascunhos da folha de discursiva (antes ficavam só no aparelho, em `-disc-rasc`) |

Documentos grandes ficam à parte: `nota-<id>` (texto de cada ficha do caderno), `x-<chave>` (explicação do assunto), `sim-<data>` (itens do simulado), `q-...` (explicações de pesquisa), `mapa` (ids do Notion).

No navegador, a cópia local usa a chave `<id>-v1` sem login e `<id>-v1@<conta>` com login, para duas pessoas no mesmo aparelho não se misturarem. Tema, painel do modelo e posição do tabuleiro são do aparelho e ficam sempre em `<id>-v1-theme`, `-exopen` e `-tb-w`.

## Aprendizagem ativa (estudo reverso)

- **Busca** (`#busca`): mostra o passo a passo de como estudar e revisar. A pessoa escolhe disciplina, assunto e subassunto (os assuntos são os do cronograma; os subassuntos são os subtópicos) e clica em **Incluir questão**.
- **Bússola** (`#trajeto-<id>`): duas etapas. Questão (enunciado, banca, acertou ou errou e resposta correta) e explicação. Ao salvar, a questão fica incluída no assunto; se errou, vai para o Caderno de Erros.
- **Revisões do assunto** (`#tema-d1-<assunto>` e `#tema-d14-<assunto>`, com o assunto como `disciplina|assunto` codificado): 24 horas e 14 dias contados do primeiro dia com questão incluída no assunto. O site sorteia 3 questões do assunto e mostra os enunciados; a pessoa responde às duas perguntas de Feynman (a segunda é sempre um exemplo prático do dia a dia) sem ver as explicações, compara, e escreve (24 horas) ou revê (14 dias) o resumo pessoal do assunto. As questões sorteadas ganham a revisão (`tema`) no histórico.
- **Revisão de 7 dias** (`#rev-d7`): de cada questão; 15 a 20 questões misturadas, com o enunciado, acerto e tempo. Revisão feita não se repete; atrasada continua pendente. Endereços antigos (`#rev-d1-<questão>`, `#rev-d14`) levam para a revisão do assunto.
- **Caderno de Erros** (`#erros`): erro da primeira tentativa ou de revisão; volta 14 dias depois da última ocorrência (`#rev-erro-<id>`) e só se resolve com uma nova tentativa certa.
- **Fonte** (`#fonte`): abre quando todo assunto do plano tem questão concluída (ou está concluído no cronograma). Fila: atrasadas, baixo acerto (menos de 60% com pelo menos 2 tentativas, `#rev-ref-<id>`), agendadas para hoje, reforço de 14 dias e Caderno de Erros.
- **Caderno** (`#resumos`, `#tema-<assunto>`, `#resumo-<id>`): os assuntos com questões, com pesquisa e filtros; cada assunto tem o resumo pessoal (editável), as questões, as revisões, as dificuldades e a evolução; cada questão tem os sete blocos (resumo do assunto, explicação, questão de origem, resposta correta, histórico de revisões, dificuldades e evolução do acerto). As fichas antigas continuam em `#caderno`.
- **Evolução** (`#painel`): indicadores, acerto por dificuldade, primeira tentativa contra revisões, evolução semanal, erros recorrentes, por disciplina e melhores e piores assuntos, com filtro de disciplina e período. A evolução do cronograma continua em `#evolucao`.
- **Configurações** (`#config`): ritual ligado ou não, fase do estudo e, para quem tem plano próprio, tipo de edital e data da avaliação (`JP_NUVEM.salvaPlano`).
- **Menu**: Início, Hoje, o resto em ordem alfabética (Busca, Cronograma, Evolução, Fonte, Matérias, Normativos, Simulado) e Configurações por último. Caderno, Caderno de Erros, Revisões, Flashcards, Feynman, Discursivas, Mapa mental e Explicações salvas saíram do menu (os links ficam escondidos em `src/shell.html`; as páginas e os dados continuam). O botão do topo "Matérias" abre Matérias.
- **Matérias com o Caderno dentro** (`vMateriasCad`): no alto, o botão vermelho do Caderno de Erros (erros abertos e os que vencem hoje), a revisão final e a cobertura das fichas; cada matéria é uma pasta com o progresso e o acerto; cada assunto mostra aula, ficha, questões incluídas na Busca e resumo; as anotações gerais (`nota-g-…`) ficam dentro da matéria. A busca acha pelo nome do assunto e pelo texto das fichas.
- **Página do assunto** (`#assunto-<chave do cronograma>`, `vAssunto`): progresso, resumo pessoal (editável), ficha do Caderno, questões incluídas e erros. `#caderno` e `#resumos` levam a Matérias; `#tema-<assunto>` leva à página do assunto; a ficha volta para a página do assunto (`nVoltarDe`). O backup das fichas fica em Configurações.
- **Hoje**: a fila de hoje são as revisões de 24 horas e 14 dias dos assuntos (`eaFilaHoje`); o reforço sugerido é a lista de assuntos da disciplina com menor acerto (`JP_APREND.reforcoSugerido`). O assunto do dia na semana abre a Busca já escolhido (`#busca-<assunto>`), e o link Caderno, no lugar de detalhes, abre a ficha do assunto no Caderno. No Início, a casa de hoje do tabuleiro abre o Hoje.
- **Cronograma**: abre sempre no calendário do mês (`vCronCal`); dá para trocar para a lista (a data fica presa no alto ao rolar) enquanto se está na página. Clicar num dia do calendário abre a lista naquele dia.
- **Normativos**: "Leis citadas nas suas questões" (`JP_APREND.normasDasQuestoes`): artigos, leis, leis complementares, decretos, decretos-lei, emendas, medidas provisórias, Constituição e códigos achados no enunciado, na resposta correta e na explicação das questões incluídas, com as questões e o link para a lei seca quando o plano tem.
- **Ritual**: respiração guiada (inspira 4 s, pausa 2 s, solta 6 s, três vezes) e 30 s de foco num ponto, uma vez por acesso (`sessionStorage`), com Pular e Esc. Não aparece em navegador automatizado, a não ser com `window.__TESTA_RITUAL`.
- **Domínio**: incluir a questão não domina; dominado pede 2 recuperações depois da primeira, as duas últimas certas e 80% ou mais nelas. Reforço: 2 erros nas recuperações, ou menos de 50% com pelo menos 2.
- **IA**: com o Claude disponível (site dentro do claude.ai), ele escreve a explicação sob pedido e avalia as respostas de Feynman (precisão, compreensão, clareza e palavras próprias). Sem ele, a pessoa marca esses quatro pontos comparando com as explicações, e o site aponta o que faltou e se a resposta está curta, copiada da explicação ou só repete a pergunta.

## Rotas

`#inicio` (tabuleiro e Evolução; `#evolucao` abre aqui) · `#hoje` · `#cronograma` · `#revisoes` · `#caderno` (`#nota-<id>`, `#caderno-rev-<prova>`) · `#flashcards` · `#feynman` (`#fey-<data>`, `#feyq-…`, `#feyrev-…`) · `#discursivas` (`#d-<n>`) · `#normativos` (`#lei-<id>`, `#lei-revisar`) · `#mapa` · `#evolucao` · `#simulados` (`#sim-<data>`) · `#materias` · `#explicacoes` (`#x-<chave>`, `#q-…`) · `#pdf-<id>`.

## Claude

`window.claude.use("sample")` com o modelo e o esforço de `CFG.claude`. Respostas em texto (com streaming) ou JSON validado. Todos os pedidos começam com o perfil `PROF` (professora da banca, português simples, sem inventar artigo ou prazo). Erros viram mensagens em português (`aiErr`). Sem Claude disponível, os botões ✦ somem.

## Login com usuário e senha e banco no Supabase

Com o bloco `nuvem` em `concurso.json`, o portão (`src/nuvem.js`) roda antes do app:

1. Sem `nuvem`, dentro de um artifact (iframe), com `window.claude` ou com `window.JP_SEM_NUVEM`, roda o app na hora.
2. Carrega `vendor/supabase.js` e lê a sessão. Sem sessão, mostra o formulário de usuário e senha. O Supabase só aceita contas com e-mail, então o usuário vira `<usuario>@<nuvem.dominioUsuarios>` antes do `signInWithPassword`; esse endereço é só um identificador e não recebe e-mail. Senha errada, usuário com `@`, falta de internet e conta não ativada têm mensagens próprias.
3. Com sessão, chama `minha_conta()`, que responde `{autorizado, admin}`. Fora da lista, mostra "Seu acesso foi removido". Sem internet, abre com a cópia local da pessoa.
4. Se a conta tiver `user_metadata.trocar_senha` (senha provisória), pede uma senha nova, com pelo menos 6 letras e 2 números, antes de seguir.
5. Se o aparelho tiver dados de antes do login e a conta estiver vazia, pergunta se leva esses dados para a conta.
6. Quem tem `plano_do_site` na lista de autorizados usa o plano embutido no build. Os outros: com `estado/plano` pronto, `aplicaPlano` monta o cronograma (`JP_CRONOGRAMA.monta`) e troca `SCHED`, `CFG`, `CARDS`, `PROVAS`, `DISC`, `EXEMPLO`, `LEI_IDX` e `MAPA`, que o build declara com `let`. Sem plano, abre o assistente (`JP_ASSISTENTE.abre`), que grava `estado/plano` ao gerar.
7. Monta `window.JP_NUVEM` (`conta`, `db`, `sair`, `lista`, `criaConta`, `novaSenha`, `planos`, `refazer`, `remove`), põe a conta no menu lateral, tira do menu as seções sem conteúdo para quem usa o próprio plano (`CFG.semIA`) e roda o app.

### Plano de cada pessoa

- `estado/plano`: `{versao, concurso, cargo, cargoEdital, banca, formato ("CE" ou "ME"), inicio, horaInicio, horas[segunda..domingo], materias: [{nome, horas, assuntos}], prontoEm}`. O cronograma não é guardado: sai sempre igual das mesmas respostas.
- Cronograma: blocos de 50 minutos nas horas de cada dia, a partir do horário de início; a matéria mais atrasada em relação ao tempo pedido vai primeiro; o tempo de um assunto que não cabe no dia vira blocos de exercícios nos dias seguintes; os subtópicos do edital (3.1, 3.2…, guardados dentro do texto do assunto) viram partes próprias, espalhadas pelos dias, e o tempo da matéria é dividido pelo número de partes, com os subtópicos pequenos do mesmo tópico dividindo um bloco (`JP_CRONOGRAMA.subtopicos` separa; o terceiro nível, como 3.2.1, fica dentro do 3.2); revisão semanal e, a cada 4 semanas depois de um quarto do conteúdo, um simulado no dia com mais horas. O id e a chave são de cada parte; o id vem do nome da matéria e do texto da parte, e o tópico sem subtópicos mantém o id de antes.
- Avaliação: `CFG.formato` decide a nota das questões registradas (`CE`: (2·certos − n)/n; `ME`: certos/n). Sem IA, o simulado é feito num banco de questões e o resultado (certos, errados, brancos) é registrado à mão.
- Edital: lido no navegador com o PDF.js de `vendor/`. A leitura acha o anexo de conteúdos, o cargo (sem diferença de acento, maiúscula ou travessão, mesmo quebrado em linhas), os conhecimentos básicos (do cargo ou comuns) e os específicos, e separa os assuntos por numeração ou por frases. Tira o cabeçalho e o rodapé que se repetem nas bordas das páginas (o PDF chega com as páginas separadas por `\f`) e as linhas de número de página; linha que começa com o próximo subtópico (4.2 depois de 4.1) continua a matéria; "Nome: 1 Assunto" abre matéria mesmo com número de lei no nome; o hífen no fim da linha fica (palavra composta). A pessoa sempre confere o resultado.

Ninguém se cadastra sozinho (o cadastro aberto fica desligado no Supabase). As contas nascem na tela Pessoas autorizadas: `criaConta(usuario)` e `novaSenha(usuario)` chamam a função `contas` (`supabase/functions/contas`, corpo `{usuario, acao}`), que confere com `minha_conta()` se quem chamou administra o site. Com `criar`, o usuário não pode existir; a função o inclui na lista e cria a conta. Com `senha`, a conta precisa existir; a função troca a senha. A senha é sempre provisória (7 letras e 3 números) e liga `trocar_senha`; ela aparece uma vez na tela, para quem administra passar à pessoa. O nome de usuário tem de 3 a 20 caracteres (`a-z`, `0-9`, `.`, `-`, `_`, começando por letra ou número).

O `db` tem a mesma interface do banco do artifact (`doc("estado/<caminho>")` com `get`, `set`, `delete`, `onSnapshot`), então as telas não sabem de onde vêm os dados. Cada documento é uma linha de `estado` (`user_id`, `caminho`, `dados`, `atualizado_em`). `onSnapshot` busca ao abrir, ao voltar para a aba, ao voltar a internet e a cada 60 segundos, só o que mudou desde a última leitura.

A função `contas` também tem as ações `planos` (quem já montou o próprio plano), `refazer` (apaga `estado/plano` da pessoa, menos de quem usa o plano do site), `permitirRecomeco` (liga ou desliga `autorizados.pode_recomecar`) e `recomecar`, a única que a própria pessoa chama: com a permissão ligada, apaga todas as linhas dela menos `notas` e `nota-*`, grava `estado/recomeco` com a hora e desliga a permissão. Ao entrar, o portão compara `estado/recomeco` com a marca local e, se o recomeço for mais novo, apaga a cópia local antes de o app rodar, para o progresso antigo não voltar para a nuvem.

Super revisão: `estado/plano` pode trazer `super` (grade semanal de questões por caderno, fases, rotina e discursiva do dia). Com ele, `JP_CRONOGRAMA.monta` monta os dias pela grade, com os mesmos assuntos (ids e chaves) do cronograma comum espalhados pela fase "edital", e o menu ganha a página Super revisão (`#super`), que lança as questões do dia em `estado/ext`. Se alguma matéria do plano ficar fora da grade, vale o cronograma comum.

Partes novas do estado: `estado/regs` (questões incluídas com todo o histórico), `estado/temas` (por assunto: revisões de 24 horas e 14 dias, o resumo pessoal e, opcional, `base`, o dia de onde essas revisões contam, usado para espalhar assuntos importados no mesmo dia), `estado/erros` (Caderno de Erros) e `estado/prefs` (ritual). `estado/plano` ganhou `edital` ("pre" ou "pos"), `dataProva` e o grupo de cada matéria. Nada disso precisou de migração no banco.

No banco: as regras de acesso deixam cada pessoa ler e gravar só as próprias linhas, e só enquanto o e-mail estiver em `autorizados`. A lista só é lida e alterada por quem é admin, e ninguém remove o próprio e-mail. As checagens ficam no esquema `privado`, fora da API. O gancho `hook_so_autorizados` (Before User Created) continua no banco e pode ser ligado como defesa extra, mas não é necessário com o cadastro aberto desligado. No painel do Supabase, desligue o cadastro aberto e crie as contas pela tela Pessoas autorizadas.

## Publicar como artifact

Peça ao Claude: *"publique `dist/index.html` como artifact, com os arquivos de `dist/normas` e `dist/vendor`, e as capacidades abaixo"*:

```json
{"db": {"rules": [{"path": "estado", "read": "owner", "write": "owner"}]}, "sample": {"images": true}}
```

`db` guarda o progresso na nuvem (só você lê e escreve). `sample` liga os recursos ✦ e o envio de fotos. Para atualizar, gere de novo e publique no mesmo link: o progresso fica, porque está no banco e não no HTML.

## Testes

`node testes/smoke.js dist` abre o site num Chromium sem tela, com banco e Claude simulados, passa por todas as telas em largura de computador e de celular, conclui um bloco e responde um item. Falha se houver erro de JavaScript ou rolagem horizontal. `--fotos` salva capturas em `testes/fotos/`.

Com o bloco `nuvem`, o mesmo arquivo testa o login com um Supabase de mentira: formulário de usuário, senha errada, usuário com `@`, entrada, gravação e volta da nuvem, falta de internet, falha ao gravar, troca de pessoa no mesmo navegador, acesso removido, sessão inválida, senha provisória no primeiro acesso com a regra de 6 letras e 2 números, dados de antes do login e a tela Pessoas autorizadas (incluir usuário novo com senha provisória, usuário repetido ou fora da regra, Nova senha, remover). Nas páginas de lei, mede se a largura passa da tela. Também cobre o plano de cada pessoa (cronograma, banca, menu e simulado registrado), o assistente inteiro com um PDF de teste (`testes/editais/gera_pdf.py`) e Liberar para refazer. `node --test testes/*.test.js` testa a leitura do edital e a montagem do cronograma. `SO=nuvem node testes/smoke.js dist` roda só essa parte. As regras do banco real são conferidas por `supabase/testes/rls.sql`, que roda numa transação e não grava nada.
