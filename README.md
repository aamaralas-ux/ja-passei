# Já Passei — plataforma de estudo com IA

Plataforma web de estudo que transforma técnicas de aprendizagem (repetição espaçada, revisão ativa, Feynman, simulados) em uma rotina diária guiada, com correção de respostas dissertativas pelo Claude.

## Problema

Quem estuda para provas longas lida com muito conteúdo, pouco tempo e nenhuma visibilidade do que já domina. Planilhas e cronogramas estáticos não dizem o que revisar hoje, não medem domínio e não dão retorno sobre respostas escritas.

## O que fiz

Desenhei e construí o produto de ponta a ponta, do método ao código:

- **Motor de estudo:** cronograma em blocos, fila diária com repetição espaçada por grau de certeza, critérios de domínio (80/60/20) e revisões em 1, 7, 14 e 30 dias.
- **Aprendizagem ativa:** itens certo/errado com motivação, Caderno de Erros por tipo de erro, técnica de Feynman diária, leitura ativa de normas com grifo, lacunas e memorização.
- **IA aplicada:** correção de discursivas pelo Claude no formato da prova (esqueleto, padrão de resposta, fórmula de nota), assistente de primeiro acesso que lê o edital em PDF e monta o plano da pessoa.
- **Produto multiusuário:** login por usuário e senha, dados de cada pessoa isolados no Supabase com regras de acesso por linha (RLS), administração de contas.
- **Qualidade:** testes unitários (Node) e testes de fumaça de todas as telas no computador e no celular (Playwright).

## Resultado

- Rotina de estudo que se organiza sozinha: a tela inicial mostra o que fazer hoje e o que está atrasado.
- Domínio medido por assunto, com projeção e alertas na aba Evolução.
- Repositório-modelo: para outro objetivo, basta preencher a pasta `dados/` e rodar o build. Este repositório traz só o exemplo neutro.

Stack: JavaScript sem framework, Python (build e ferramentas), Supabase (Postgres + RLS + Edge Functions), Vercel, PDF.js, Claude API.

## Começo rápido

```bash
python3 ferramentas/build.py            # usa dados/ se houver dados/concurso.json; senão, o exemplo
python3 -m http.server -d dist 8000     # abra http://localhost:8000
```

No navegador comum, o progresso fica só naquele aparelho e os recursos ✦ (Claude) ficam ocultos. Publicado como artifact do Claude, o progresso vai para a nuvem e os recursos ✦ aparecem (veja [Publicar](#publicar)).

O exemplo em `exemplo/` é neutro: o conteúdo é o próprio método (as matérias de mentira se chamam "Fundamentos do Método", "Técnicas Ativas" e "Prova e Discursiva"). Serve para ver tudo funcionando e como molde dos arquivos.

## Montar um concurso novo

1. `cp -r exemplo/* dados/` e apague o que não for usar.
2. **`dados/concurso.json`**: nome, cargo, banca, data da prova, provas (itens, pesos, mínimos), formato da discursiva. Só escreva o que muda em relação ao padrão.
3. **`dados/cronograma.json`**: um bloco por assunto e horário. Dê um `id` fixo a cada bloco.
4. **`dados/itens.json`**: itens certo/errado autorais por assunto, com motivação.
5. Opcionais: `discursivas.json`, `discursiva-modelo.json`, `mapa-mental.json` e normas em `dados/normas/` (use `ferramentas/norma_txt_para_json.py`).
6. `python3 ferramentas/build.py` e confira a mensagem final (quantos blocos, assuntos, itens…).

Formatos e todos os campos: [`docs/CONFIGURACAO.md`](docs/CONFIGURACAO.md).

Dá para pedir ao Claude para montar esses arquivos a partir do edital e do seu cronograma: ele lê `docs/CONFIGURACAO.md` e preenche `dados/`.

## Publicar

Peça ao Claude: *"publique `dist/index.html` como artifact, com os arquivos de `dist/normas` e `dist/vendor`, com as capacidades `db` (regra: caminho `estado`, dono lê e escreve) e `sample` (com imagens)"*. Detalhes em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md#publicar-como-artifact).

Para atualizar o conteúdo, gere de novo e publique no mesmo link. O progresso não se perde, porque fica no banco do site.

### Publicar com login (Vercel e Supabase)

Com um bloco `nuvem` em `dados/concurso.json` (endereço e chave **publicável** do seu projeto Supabase), o site ganha login por nome de usuário e senha, e os dados de cada pessoa ficam no banco. As migrações estão em `supabase/migrations/`; um `git push` publica na Vercel com `vercel.json`.

## Testes

```bash
npm install && npx playwright install chromium   # uma vez
npm test                                         # build + todas as telas, no computador e no celular
```

## Pastas

```
src/                  motor: casca, estilos, app.js, mapa.js
ferramentas/          build.py, norma_txt_para_json.py
exemplo/              dados de demonstração (neutros)
dados/                seus dados (vazio no modelo)
testes/               teste de fumaça
vendor/pdfjs/         PDF.js (Apache-2.0)
docs/                 método, configuração, arquitetura
```

Histórico de versões: [`CHANGELOG.md`](CHANGELOG.md).

## Regras que vieram do uso real

- Não copie questões de bancos pagos; escreva itens autorais ou gere com o Claude.
- Nunca entregue login e senha de bancos de questões a ninguém, nem ao Claude.
- Atrasos não são remarcados sozinhos: o site mostra e você decide.

## Aviso

Este é o repositório-modelo, publicado como portfólio: traz só os dados de exemplo (matérias fictícias sobre o próprio método) e um regulamento de exemplo. Nenhum dado pessoal ou de conta está incluído.
