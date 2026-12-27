# Cérebro — Central de agentes

Painel open source para cadastrar perfis de agentes de IA e distribuir tarefas de desenvolvimento e revisão de código usando Claude (Anthropic) ou modelos disponíveis no OpenRouter.

## MVP

- Cadastre agentes com nome, especialidade e instruções próprias.
- Escolha Claude ou OpenRouter para cada agente, distribua tarefas e receba as respostas do provedor selecionado.
- Consulte as tarefas recentes; agentes e histórico ficam salvos no armazenamento local do navegador.
- As chaves de API são usadas somente no servidor e nunca são enviadas ao navegador.

Neste MVP, um agente é um perfil de instruções para o provedor de IA selecionado — não um processo autônomo que edita ou executa código. A execução real de código, autenticação, banco de dados compartilhado e colaboração entre usuários ficam para etapas futuras.

## Requisitos

- Node.js 20.9 ou superior
- Uma chave da API da Anthropic e/ou uma chave da API do OpenRouter

## Executar localmente

```bash
npm install
cp .env.example .env.local
```

Adicione a(s) chave(s) do(s) provedor(es) desejado(s) em `.env.local`:

```dotenv
ANTHROPIC_API_KEY=sua-chave
ANTHROPIC_MODEL=claude-sonnet-5-6
OPENROUTER_API_KEY=sua-chave
OPENROUTER_MODEL=z-ai/glm-5.3:free
```

Cada agente pode usar Claude (Anthropic) ou OpenRouter; a chave do provedor escolhido é necessária para executar a tarefa. `ANTHROPIC_MODEL` e `OPENROUTER_MODEL` são opcionais e usam `claude-sonnet-5-6` e `z-ai/glm-5.3:free` por padrão, respectivamente. Depois inicie o painel:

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

As tarefas enviadas são encaminhadas ao provedor selecionado no agente (Anthropic ou OpenRouter) para processamento. As chaves são usadas somente no servidor e nunca são enviadas ao navegador. O histórico e os perfis ficam somente no navegador atual; limpar os dados do navegador os remove. Não coloque segredos ou dados sensíveis nos prompts. A aplicação não executa código enviado pelo usuário.

Este MVP ainda não tem autenticação, controle de acesso ou limite de uso. Use localmente; não o publique aberto na internet até implementar essas proteções, pois terceiros poderiam consumir sua cota da API.
