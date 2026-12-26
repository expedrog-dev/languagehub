# languageHub

Caderno digital de inglês, espanhol e alemão: flashcards com repetição espaçada (SM-2), quizzes de texto, áudio e vídeo, diagnóstico de pontos fracos, provas de proficiência (A1 a C2), widgets, ofensiva e XP.

Projeto da disciplina Experiência Criativa (PUCPR). Equipe: Giovanna, Pedro, Ashley, Cristian e Otávio.

## Como abrir

- **Online (Vercel, com contas):** o site oficial roda na Vercel com o banco MongoDB Atlas. Cada aluno cria uma conta com e-mail e senha, o progresso fica salvo na conta (dá para continuar em qualquer aparelho) e o ranking mostra a turma de verdade.
- **Sem servidor (GitHub Pages ou `python3 -m http.server 8000`):** o app funciona igual, mas o progresso fica só no navegador e o ranking mostra só você. Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia a leitura do `data/content.json`.

### Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Nome | O que é |
| --- | --- |
| `MONGODB_URI` | String de conexão do cluster no MongoDB Atlas |
| `MONGODB_DB` | Nome do banco (opcional, padrão `languagehub`) |
| `SESSION_SECRET` | Segredo longo e aleatório que assina as sessões |

Veja `.env.example`. Para rodar localmente com o servidor: `npm install` e `vercel dev`.

## Banco de dados (MongoDB Atlas)

| Coleção | Conteúdo |
| --- | --- |
| `users` | Conta: e-mail (único), nome, hash da senha (bcrypt), hash do código de recuperação, versão da sessão, datas |
| `progress` | Progresso de cada aluno (`_id` = id da conta, `data` = cartões, quizzes, XP, ofensiva) |
| `leaderboard` | Placar de cada aluno (XP total, XP da semana, ofensiva), calculado pelo servidor |
| `widgetTokens` | Hash da chave do widget de cada aluno (a chave em si nunca é guardada) |
| `loginAttempts` | Trava tentativas de senha e de código (8 a cada 15 min), apaga sozinha |

## API (`/api`)

| Rota | Função |
| --- | --- |
| `POST /api/auth/register` | Cria a conta, já entra e devolve o código de recuperação (uma única vez) |
| `POST /api/auth/login` | Entra |
| `POST /api/auth/logout` | Sai |
| `POST /api/auth/password` | Troca a senha e desconecta os outros aparelhos |
| `POST /api/auth/recovery` | Gera um código de recuperação novo |
| `POST /api/auth/reset` | "Esqueci a senha": e-mail + código criam uma senha nova |
| `GET /api/me` · `PATCH /api/me` · `DELETE /api/me` | Quem está logado · trocar o nome · excluir a conta e os dados |
| `GET /api/lembrete?hora=19:00` | Evento diário para o calendário |
| `GET /api/progress` · `PUT /api/progress` | Ler e salvar o progresso |
| `GET /api/leaderboard?period=week\|all` | Ranking com os nomes |
| `POST /api/widget` · `DELETE /api/widget` | Criar a chave do widget · desligar |
| `GET /api/widget` | Resumo do dia, com a chave (`Authorization: Bearer`) ou a sessão |

A sessão fica num cookie `httpOnly` assinado; o navegador nunca vê a senha nem o token.

## Conteúdo

| Língua | Temas | Questões | Flashcards | Itens de prova |
| --- | --- | --- | --- | --- |
| Inglês | 24 | 220 | 114 | 120 |
| Espanhol | 31 | 256 | 174 | 120 |
| Alemão | 31 | 252 | 180 | 120 |

Os temas ficam sempre separados por categoria. O progresso dos cartões é por língua; XP e ofensiva são da pessoa.

## Prova de proficiência

Vai do A1 ao C2 em etapas de 10 questões (gramática, vocabulário, leitura, escuta e escrita). Com 70% ou mais, sobe de nível. O resultado é uma estimativa para guiar o estudo, não um certificado oficial.

## Widgets

- **iPhone e iPad:** o app gera um código para o Scriptable, com uma chave pessoal que só lê o resumo.
- **Outros aparelhos:** `widget.html` é um mini-painel que pode ser instalado pelo navegador.

## Testes

`npm test` confere as regras da prova, a integridade dos conteúdos e o widget. `node scripts/dev-local.mjs <pasta com mongodb-memory-server>` roda o site e a API com um banco temporário.

## Estrutura

| Arquivo | Função |
| --- | --- |
| `index.html` | Estrutura da página |
| `css/styles.css` | Visual (caderno verde-claro, cores dos temas, versão celular) |
| `js/store.js` | Progresso no navegador e junção com o da conta |
| `js/srs.js` | Repetição espaçada SM-2 |
| `js/xp.js` | XP, ofensiva e ranking |
| `js/search.js` | Busca sem acento com filtros |
| `js/ui.js` | Ícones, voz e componentes visuais |
| `js/cloud.js` | Conta do aluno, salvamento na nuvem e ranking (fala com a `/api`) |
| `api/` | Back-end serverless da Vercel (login, progresso e ranking no MongoDB) |
| `js/app.js` | Telas e fluxos do app |
| `js/langs.js` | Línguas disponíveis |
| `js/exam.js`, `js/exam-core.js` | Prova de proficiência (tela e regras) |
| `js/conta.js` | Código de recuperação, senha e exclusão da conta |
| `js/ajustes.js`, `js/theme.js` | Ajustes, tema escuro, lembrete e instalação |
| `sw.js`, `manifest.webmanifest` | App instalável e uso sem internet |
| `privacidade.html` | Privacidade |
| `js/widgets.js`, `js/widget-script.js` | Janela de widgets e código do iPhone |
| `widget.html`, `js/widget-panel.js`, `js/resumo.js` | Mini-painel e resumo do dia |
| `data/content.json`, `data/es.json`, `data/de.json` | Temas, questões e flashcards de cada língua |
| `data/exams/` | Banco de questões das provas |
| `data/palavras.js` | Palavra do dia |
| `data/media/` | Áudios e vídeos das questões |

Sem servidor, o ranking mostra só você.

A escuta usa gravações em voz sintética (Piper: LJSpeech, davefx e Thorsten, de domínio público ou CC0). Se a gravação não abrir, a voz do aparelho lê a frase.

Arquivo novo que a página carrega entra também na lista `SHELL` do `sw.js`; o teste avisa se faltar.
