# O método de estudo

Este documento descreve todas as técnicas que o site aplica, com as regras exatas e onde cada número pode ser ajustado (`concurso.json`). O conteúdo das matérias muda a cada concurso; o método não.

A base científica, em uma linha por técnica:

| Técnica | Por que funciona | Referência |
|---|---|---|
| Testar-se em vez de reler | Recuperar a informação fortalece a memória mais do que revê-la | Roediger e Karpicke (2006) |
| Revisão espaçada | O esquecimento é rápido nos primeiros dias; revisar em intervalos crescentes fixa com menos tempo total | Ebbinghaus; Cepeda e colegas (2006) |
| Prática intercalada | Misturar assuntos parecidos treina distingui-los | Rohrer e Taylor (2007) |
| Interrogação elaborativa / Feynman | Explicar o porquê com as próprias palavras liga o conteúdo ao que já se sabe e expõe lacunas | Dunlosky e colegas (2013) |
| Calibração da certeza | Saber o quanto se sabe decide quando responder numa prova que pune o erro | metacognição |
| Efeito de produção | Ler e responder em voz alta melhora a lembrança | MacLeod e colegas |
| Codificação dupla | Prazos, listas e graus ficam melhores em tabela ou esquema | Paivio |

Reler e grifar, usados sozinhos, ficaram entre as técnicas de menor utilidade na revisão de Dunlosky e colegas (2013). Por isso, aqui todo grifo vira teste (lacuna) e toda leitura termina em item para julgar.

---

## 1. Cronograma em blocos

- Cada bloco tem data, horário, prova (P1, P2, P3, Discursiva ou Revisão) e tipo (Questões, Discursiva, Revisão, Simulado).
- Bloco de **Questões** = um assunto (subtema do edital), com chave curta (ex.: `DA03`). É a unidade de tudo: itens, revisões, critérios e explicações.
- Você marca o bloco como concluído no site. Atrasados ficam marcados em vermelho e **não são remarcados automaticamente** (decisão consciente: remarcar é escolha sua).
- A tela inicial mostra a semana em blocos de horário e matéria, o tempo planejado por prova e onde o cronograma esperava você hoje.

## 2. Itens certo/errado com motivação

- Cada item é uma afirmação para julgar, no padrão da banca de certo ou errado, com gabarito e **motivação**: por que está certo, ou exatamente onde está o erro.
- Itens autorais. Questões de bancos pagos não são copiadas: o site só abre a busca do banco de questões (`bancoQuestoes`).
- Itens podem ser marcados como **difíceis**; os gerados pelo Claude já nascem no nível difícil.

## 3. Repetição espaçada com grau de certeza

Depois de responder, você diz a certeza: **Certeza**, **Acho** ou **Chute**. O agendamento (`srs.intervalos`, padrão 1, 3, 7, 14, 30, 60 dias):

| Resposta | Efeito |
|---|---|
| Erro, branco ou chute (mesmo certo) | volta para a primeira caixa: reaparece amanhã |
| Acerto com "Acho" | mantém a caixa |
| Acerto com "Certeza" | sobe uma caixa: o intervalo cresce |

**Fila do dia** = itens vencidos + até `srs.novosPorDia` (20) itens novos dos assuntos já concluídos (difíceis primeiro) + `srs.extrasAtencao` (10) itens extras de cada assunto em **Atenção** cuja primeira revisão vence hoje. A fila é embaralhada (prática intercalada).

Atalhos de teclado: C, E, B (certo, errado, branco); 1, 2, 3 (certeza, acho, chute); Enter (próximo).

## 4. Tipos de erro e Caderno de Erros

Todo erro recebe um tipo (`tiposErro`): **Não sabia**, **Confundi conceitos**, **Pegadinha**, **Falta de atenção**, **Tempo**. O tipo indica o remédio: estudar a matéria, comparar conceitos vizinhos, treinar a troca da banca, desacelerar, cronometrar.

Os erros dos assuntos em **Reforço** entram numa fila para o Caderno de Erros. A verificação diária (opcional) envia essa fila ao Notion, uma vez cada erro. O botão "Copiar erros" leva os erros para onde você quiser.

## Página inicial: o tabuleiro

O caminho percorre a página, cada casa é um dia, e a Evolução fica entre as curvas. O dado é a sua posição: ele para no primeiro dia com assunto ainda não concluído, então avança pelo que você fez, e não pelo calendário. O contorno marca o dia de hoje, e a distância entre os dois mostra o atraso ou a folga.

- **Até a metade**, o dado anda pelas casas.
- **Depois da metade**, ele fica no meio, e as casas sobem, trazendo os dias seguintes. A ponta do caminho mostra quantos dias já subiram.
- **No trecho final**, os últimos dias já estão à vista, e o dado volta a andar até a casa FIM, no fim do último edital.

O fim só aparece nesse trecho; antes, o caminho some aos poucos. Provas além das casas visíveis ficam em placas tracejadas. O número de casas visíveis depende do comprimento do caminho, que cresce com a Evolução.

## Caderno de anotações

O que você aprende em outros aplicativos só vira base de revisão quando é consolidado. Por isso, o caderno tem **uma ficha por assunto**, ou uma ficha geral da matéria, e não uma lista de anotações soltas.

- **Entrada**: você cola o que veio de fora, com a origem, sem se preocupar com a organização.
- **Resumo-base**: o texto único, com as suas palavras, que você atualiza quando quiser. É o que entra na revisão.
- **Situação**: rascunho ou pronto. Só ficha pronta entra na revisão final.
- **Cobertura**: quantos assuntos de cada prova têm resumo pronto e quais foram concluídos sem resumo.
- **Revisão final**: por prova, com o texto escondido até você tentar lembrar. Cada ficha revisada conta na rodada, e dá para imprimir tudo.
- **Backup**: exporta e importa as fichas num arquivo. Sem o banco do artifact, elas ficam só no navegador.

## 5. Critérios de domínio (80/60/20)

Status de cada assunto, recalculado a cada resposta (`criterios`):

| Status | Regra | O que o site faz |
|---|---|---|
| **Dominado** | acerto ≥ 80% com ≥ 20 itens ponderados | nada extra |
| **Atenção** | 60% a 79% | +10 itens na primeira revisão |
| **Reforço** | < 60% | sugere bloco extra (`reforcoMin`, 40 min) e manda os erros ao Caderno |
| **Amostra pequena** | < 20 itens ponderados | o percentual ainda não decide nada |

Pesos: questões objetivas (banco, questões do dia, PDFs e simulados) valem 1. Itens próprios (flashcards) valem 0,5 enquanto o assunto tiver menos de 20 objetivas; a partir daí, só as objetivas contam.

Alertas que mudam o status ou aparecem na Evolução:
- **Feynman baixo**: média das três últimas notas de Feynman < 6 rebaixa Dominado para Atenção.
- **Falsa segurança**: flashcards ≥ 80% (com 6+ respostas) e questões < 60% (com 10+): reconhece o texto, mas não aplica.
- **Queda**: acerto da última semana 15 pontos abaixo da anterior (10+ questões em cada).

## 6. Revisões do assunto

Concluir um assunto agenda revisões em 1, 7, 14 e 30 dias (`revisoesAssunto`). Cada revisão pode ser feita com os itens C/E do assunto. A primeira revisão de um assunto em Atenção vem com itens extras na fila.

**Revisão geral** (opcional, `revisaoGeral`): num dia escolhido, o site monta uma rodada com 3 itens por revisão vencida, misturados, e dá cada assunto como revisado quando você completa os itens dele.

## 7. Questões do dia

Registro rápido por matéria: questões, acertos e fonte (`fontes`). Entram no critério dos assuntos marcados como blocos do dia. Você também pode anexar o **PDF de questões** que resolveu (seção 12).

## 8. Técnica de Feynman (treino diário)

- Todo dia, 5 perguntas abertas. Você **explica com as próprias palavras**, como para alguém que não estuda para concursos, sem jargão e com exemplo do cotidiano.
- O site escolhe os assuntos em **vagas**: *Refazer* (nota < 6), *Falsa segurança* (flashcard alto e questão baixa), *Nunca feito* (aulas estudadas, ainda sem Feynman) e *Menor domínio*. No modo automático, mistura as vagas.
- Formato **contraste**: a pergunta pede a diferença entre duas regras ou conceitos parecidos que a banca troca. Só dá nota 7+ se a diferença ficar clara dos dois lados.
- O Claude corrige com nota de 0 a 10, o que faltou e o que está impreciso, e mostra a resposta de referência depois.
- **Segunda chance** na hora: nota < 6 permite explicar de novo, em 2 ou 3 frases, só o que faltou (até 3 tentativas). As duas notas ficam gravadas.
- **Revisões espaçadas**: pergunta com nota < 6 volta em 3, 7, 10 e 14 dias (`feynman.revisoes`).
- Ditado por voz, quando o navegador permite (efeito de produção).

## 9. Discursivas

Formato de prova completa: **Q1** (texto dissertativo a partir de texto motivador) + **Q2** (situação-problema com caso e dados). Números em `discursiva`.

Ferramentas de cada questão:
1. **Esqueleto** antes de escrever: introdução, um bloco por aspecto (linhas sugeridas proporcionais aos pontos) e conclusão.
2. **Folha** pautada, sem corretor ortográfico (como na prova), com contagem de linhas estimadas (70 caracteres por linha manuscrita) e aviso de limite.
3. **Padrão de resposta** bloqueado até você escrever. Depois, você marca os conceitos-chave que o seu texto trouxe e o site estima a nota de conteúdo.
4. **Nota** pela fórmula da banca: `NC − k × NE ÷ TL` (conteúdo menos erros de língua ponderados pelas linhas escritas).
5. **Correção com o Claude**: por foto da folha manuscrita ou pelo texto; devolve NC, NE, TL, nota por aspecto, erros de português e o que melhorar.

**Cronômetro por fases** (`discursiva.modos`): prova completa (ex.: Q2 leitura e esqueleto → Q2 redação → Q1 leitura e esqueleto → Q1 redação → revisão), só Q1 ou só Q2. Avisa quando muda de fase.

**Prova modelo comentada** (opcional): cada parágrafo de uma resposta modelo mostra o que foi feito, como e qual exigência da banca atende, com marcas de termo técnico, dado do caso e conectivo.

Método escrito no próprio site: como montar a Q1, como resolver a Q2 (comando antes do caso; fundamento → aplicação aos dados → conclusão; distrator), gestão do tempo e o que mais desconta em português.

## 10. Leitura ativa de normas (Normativos)

- **Lei seca** organizada por títulos e capítulos recolhíveis, com sumário e busca.
- **Grifo com função**, quatro cores fixas: Importante · Conceito · Exceção/pegadinha · Prazo/número/competência. No máximo um ou dois trechos por artigo.
- **Modo lacunas**: números, prazos e palavras que a banca troca (não, vedado, poderá, deverá, somente, salvo, exceto, sempre…) viram espaços para completar.
- **Contextos** por dispositivo: pegadinha da banca, jurisprudência, exemplo prático, conexão com outra norma, doutrina, mnemônico.
- **Minha explicação**: o porquê da regra, com suas palavras (interrogação elaborativa).
- **Memorizar**: o dispositivo entra numa fila própria com intervalos de 1, 3, 7, 15, 30 e 45 dias (`normas.intervalos`). Na revisão: errei (volta amanhã), difícil (meio intervalo), fácil (sobe).
- **Claude**: "explicar simples" e "criar pegadinhas" no próprio dispositivo.
- Rotina sugerida: 15 a 20 minutos por dia na fila de lacunas, mais a leitura ativa da norma ligada ao assunto do dia.

## 11. Explicações salvas e pesquisa

- Para cada assunto, o Claude monta uma explicação em partes (visão geral com pegadinhas; conceitos; normas, jurisprudência e doutrina; como a banca cobra), salva para sempre e com **regras de honestidade**: não inventa número de artigo, acórdão ou autor; marca "conferir" quando não tem certeza.
- A explicação aceita grifos, contextos e exemplo próprio, como as normas.
- Botão para **treinar**: gera itens C/E do assunto a partir da explicação.
- **Pesquisa global**: procura em normas, itens, assuntos e explicações; se não achar, oferece gerar uma explicação sobre o termo.

## 12. PDF de questões próprias

Você anexa o PDF das questões que resolveu (com a resposta grifada). O site lê as páginas, o Claude identifica cada questão, a resposta que você marcou e o gabarito (do próprio PDF quando existir), corrige e explica. Itens certo/errado com gabarito entram na sua fila de flashcards e contam no critério do assunto.

## 13. Simulados no formato da prova

- Os dias de simulado são os blocos do tipo **Simulado** no cronograma.
- O Claude gera itens inéditos por matéria, distribuídos conforme `simulados.distribuicao` ou proporcionalmente ao número de assuntos de cada matéria.
- Cronômetro com a duração das objetivas, pausa e retomada, entrega.
- Nota pela regra da banca: acerto soma o peso da prova, erro desconta o mesmo valor, branco vale zero; mínimos por prova e total (`provas[].minimo`, `minimoObjetivas`). Diz se você passaria.

## 14. Evolução

Domínio por matéria (questões, flashcards, Feynman e escrita) · atividade dos últimos 14 dias · meta semanal de questões · **projeção** da nota líquida para o dia da prova (tendência semanal) · mapa de domínio de todos os assuntos com alertas · acerto por dia · flashcards por dia · ritmo concluído × previsto · **calibração da certeza** · por que você erra (tipos de erro) · progresso por prova · notas das discursivas · focos de amanhã · o que faltou no Feynman · o que melhorar na escrita.

## 15. Claude dentro do site

Recursos marcados com ✦: gerar itens, explicar em 1 minuto, Feynman, corrigir discursiva (inclusive por foto), explicações, pegadinhas em normas, simulados, PDF de questões. Usam o modelo configurado em `claude` (no plano original, Sonnet 5.5 com esforço médio) e o limite de uso da sua conta. Na primeira vez, o site pede permissão.

## 16. Verificação diária (opcional)

Uma tarefa agendada copia o progresso para o Notion, envia os erros dos assuntos em Reforço ao Caderno de Erros e escreve no site o relatório do dia e os focos de amanhã. (Integração opcional, não incluída neste modelo.)
