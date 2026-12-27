# Cérebro — Central de agentes

Painel open source para cadastrar perfis de agentes de IA e distribuir tarefas de desenvolvimento e revisão de código usando a API da Claude.

## MVP

- Cadastre agentes com nome, especialidade e instruções próprias.
- Distribua uma tarefa para o agente escolhido e receba a resposta da Claude.
- Consulte as tarefas recentes; agentes e histórico ficam salvos no armazenamento local do navegador.
- A chave da Anthropic é usada somente no servidor e nunca é enviada ao navegador.

Neste MVP, um agente é um perfil de instruções para a Claude — não um processo autônomo que edita ou executa código. A execução real de código, autenticação, banco de dados compartilhado e colaboração entre usuários ficam para etapas futuras.

## Requisitos

- Node.js 20.9 ou superior
- Uma chave da API da Anthropic com acesso à API Messages

## Executar localmente

```bash
npm install
cp .env.example .env.local
```

Adicione sua chave em `.env.local`:

```dotenv
ANTHROPIC_API_KEY=sua-chave
ANTHROPIC_MODEL=claude-sonnet-4-5
```

Depois inicie o painel:

```bash
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000). Não compartilhe nem faça commit do arquivo `.env.local`.

## Scripts

- `npm run dev` — servidor de desenvolvimento
- `npm run build` — build de produção
- `npm run start` — servidor de produção
- `npm run lint` — análise estática com ESLint

## Privacidade e limites atuais

As tarefas enviadas são encaminhadas à API da Anthropic para processamento. O histórico e os perfis ficam somente no navegador atual; limpar os dados do navegador os remove. Não coloque segredos ou dados sensíveis nos prompts. A aplicação não executa código enviado pelo usuário.

Este MVP ainda não tem autenticação, controle de acesso ou limite de uso. Use localmente; não o publique aberto na internet até implementar essas proteções, pois terceiros poderiam consumir sua cota da API.
