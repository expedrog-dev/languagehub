# languageHub

Caderno digital de inglês para revisão de vestibular e ENEM: flashcards com repetição espaçada (SM-2), quizzes de texto, áudio e vídeo, diagnóstico de pontos fracos, ofensiva e XP.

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
| `users` | Conta: e-mail (único), nome, hash da senha (bcrypt), datas |
| `progress` | Progresso de cada aluno (`_id` = id da conta, `data` = cartões, quizzes, XP, ofensiva) |
| `leaderboard` | Placar de cada aluno (XP total, XP da semana, ofensiva), calculado pelo servidor |
| `loginAttempts` | Trava tentativas erradas de login (8 a cada 15 min por e-mail), apaga sozinha |

## API (`/api`)

| Rota | Função |
| --- | --- |
| `POST /api/auth/register` | Cria a conta e já entra |
| `POST /api/auth/login` | Entra |
| `POST /api/auth/logout` | Sai |
| `GET /api/me` · `PATCH /api/me` | Quem está logado · trocar o nome |
| `GET /api/progress` · `PUT /api/progress` | Ler e salvar o progresso |
| `GET /api/leaderboard?period=week\|all` | Ranking com os nomes |

A sessão fica num cookie `httpOnly` assinado; o navegador nunca vê a senha nem o token.

## Conteúdo

24 temas, 220 questões e 114 flashcards de inglês do ensino médio, em 5 grupos: tempos verbais, estruturas gramaticais, vocabulário, leitura para vestibular, ouvir e assistir.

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
| `data/content.json` | Temas, questões e flashcards |
| `data/media/` | Áudios e vídeos das questões |

Sem servidor, o ranking mostra só você. O listening usa a voz do próprio navegador.
