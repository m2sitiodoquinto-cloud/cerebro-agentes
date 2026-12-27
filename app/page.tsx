"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Agent = {
  id: string;
  name: string;
  specialty: string;
  instructions: string;
  provider: Provider;
};

type Provider = "anthropic" | "openrouter";
type StoredAgent = Omit<Agent, "provider"> & { provider?: Provider };

type Task = {
  id: string;
  title: string;
  agentName: string;
  createdAt: string;
  output?: string;
  error?: string;
  status: "running" | "completed" | "failed";
};

const AGENTS_STORAGE_KEY = "cerebro-agentes";
const TASKS_STORAGE_KEY = "cerebro-tarefas";

const starterAgents: Agent[] = [
  {
    id: "implementador",
    name: "Implementador",
    specialty: "Desenvolvimento",
    instructions:
      "Analise a solicitação de desenvolvimento. Proponha uma solução clara, segura e simples. Se houver código, prefira mudanças pequenas e explique os arquivos que seriam alterados.",
    provider: "anthropic",
  },
  {
    id: "revisor",
    name: "Revisor de código",
    specialty: "Revisão",
    instructions:
      "Revise a tarefa como um engenheiro experiente. Priorize bugs, riscos de segurança e casos extremos. Seja específico e organize os achados por gravidade.",
    provider: "anthropic",
  },
];

function isAgentList(value: unknown): value is StoredAgent[] {
  return (
    Array.isArray(value) &&
    value.every(
      (agent) =>
        typeof agent.id === "string" &&
        typeof agent.name === "string" &&
        typeof agent.specialty === "string" &&
        typeof agent.instructions === "string" &&
        (agent.provider === undefined || agent.provider === "anthropic" || agent.provider === "openrouter"),
    )
  );
}

function isProvider(value: string): value is Provider {
  return value === "anthropic" || value === "openrouter";
}

function isTaskList(value: unknown): value is Task[] {
  return (
    Array.isArray(value) &&
    value.every(
      (task) =>
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        typeof task.agentName === "string" &&
        typeof task.createdAt === "string" &&
        !Number.isNaN(Date.parse(task.createdAt)) &&
        (task.output === undefined || typeof task.output === "string") &&
        (task.error === undefined || typeof task.error === "string") &&
        ["running", "completed", "failed"].includes(task.status),
    )
  );
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function Home() {
  const [agents, setAgents] = useState<Agent[]>(starterAgents);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState(starterAgents[0].id);
  const [taskPrompt, setTaskPrompt] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentSpecialty, setAgentSpecialty] = useState("");
  const [agentInstructions, setAgentInstructions] = useState("");
  const [agentProvider, setAgentProvider] = useState<Provider>("anthropic");
  const [isAddingAgent, setIsAddingAgent] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [formError, setFormError] = useState("");

  const selectedAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId),
    [agents, selectedAgentId],
  );
  const completedCount = tasks.filter((task) => task.status === "completed").length;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      try {
        const savedAgents = localStorage.getItem(AGENTS_STORAGE_KEY);
        const savedTasks = localStorage.getItem(TASKS_STORAGE_KEY);

        if (savedAgents) {
          const parsed: unknown = JSON.parse(savedAgents);
          if (isAgentList(parsed)) {
            const restoredAgents = parsed.map((agent) => ({ ...agent, provider: agent.provider ?? "anthropic" }));
            setAgents(restoredAgents);
            setSelectedAgentId(restoredAgents[0]?.id ?? "");
          }
        }
        if (savedTasks) {
          const parsed: unknown = JSON.parse(savedTasks);
          if (isTaskList(parsed)) setTasks(parsed);
        }
      } catch (error) {
        console.error("Não foi possível carregar os dados salvos no navegador:", error);
        if (!cancelled) setStorageError("Não foi possível carregar os dados locais deste navegador.");
      } finally {
        if (!cancelled) setIsLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(AGENTS_STORAGE_KEY, JSON.stringify(agents));
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      console.error("Não foi possível salvar os dados no navegador:", error);
      queueMicrotask(() => setStorageError("Não foi possível salvar. Verifique o espaço disponível no navegador."));
    }
  }, [agents, tasks, isLoaded]);

  async function handleTaskSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAgent || !taskPrompt.trim() || isRunning) return;

    setFormError("");
    setIsRunning(true);
    const task: Task = {
      id: crypto.randomUUID(),
      title: taskPrompt.trim().split("\n")[0].slice(0, 90),
      agentName: selectedAgent.name,
      createdAt: new Date().toISOString(),
      status: "running",
    };
    setTasks((current) => [task, ...current].slice(0, 30));

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          agent: {
            name: selectedAgent.name,
            instructions: selectedAgent.instructions,
            provider: selectedAgent.provider,
          },
          prompt: taskPrompt.trim(),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null || !("output" in result)) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Não foi possível executar a tarefa.";
        throw new Error(message);
      }

      const output = result.output;
      if (typeof output !== "string") throw new Error("A resposta recebida estava inválida.");
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, output, status: "completed" } : item)),
      );
      setTaskPrompt("");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Ocorreu um erro inesperado ao executar a tarefa.";
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, error: message, status: "failed" } : item)),
      );
      setFormError(message);
    } finally {
      setIsRunning(false);
    }
  }

  function handleAgentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = agentName.trim();
    const specialty = agentSpecialty.trim();
    const instructions = agentInstructions.trim();
    if (!name || !specialty || !instructions) return;

    const agent: Agent = {
      id: crypto.randomUUID(),
      name,
      specialty,
      instructions,
      provider: agentProvider,
    };
    setAgents((current) => [...current, agent]);
    setSelectedAgentId(agent.id);
    setAgentName("");
    setAgentSpecialty("");
    setAgentInstructions("");
    setAgentProvider("anthropic");
    setIsAddingAgent(false);
  }

  function updateAgentProvider(agentId: string, provider: Provider) {
    setAgents((current) =>
      current.map((agent) => (agent.id === agentId ? { ...agent, provider } : agent)),
    );
  }

  function removeAgent(agentId: string) {
    const remaining = agents.filter((agent) => agent.id !== agentId);
    setAgents(remaining);
    if (selectedAgentId === agentId) setSelectedAgentId(remaining[0]?.id ?? "");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="Cérebro, início">
          <span className="brand-mark">c</span>
          <span>cérebro<span className="brand-dot">.</span></span>
        </Link>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list" aria-label="Navegação principal">
          <a className="nav-item active" href="#visao-geral">
            <span className="nav-icon">◫</span> Visão geral
          </a>
          <a className="nav-item" href="#agentes">
            <span className="nav-icon">◇</span> Agentes
            <span className="nav-count">{agents.length}</span>
          </a>
          <a className="nav-item" href="#tarefas">
            <span className="nav-icon">↗</span> Tarefas
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-card">
            <span className="connection-dot" />
            <span>
              <strong>Claude + OpenRouter</strong>
              <small>Provedores de IA</small>
            </span>
            <span className="connection-state">API</span>
          </div>
          <div className="profile">
            <div className="avatar">C</div>
            <span><strong>Central de agentes</strong><small>MVP local</small></span>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <section className="main-area" id="visao-geral">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-sep">/</span><strong>Visão geral</strong></div>
          <div className="topbar-right">
            <span className="live-indicator"><span /> Sistema pronto</span>
            <span className="topbar-date">Central de operações</span>
          </div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">SEU ESPAÇO DE TRABALHO</p>
              <h1>Bom dia. <span>O que vamos construir?</span></h1>
              <p className="welcome-copy">Escolha um agente, delegue uma tarefa e acompanhe o resultado.</p>
            </div>
            <button className="button button-secondary" type="button" onClick={() => setIsAddingAgent(true)}>
              <span className="button-plus">+</span> Novo agente
            </button>
          </div>

          {storageError && <div className="notice notice-error" role="alert">{storageError}</div>}

          <section className="stats-grid" aria-label="Resumo">
            <article className="stat-card">
              <div className="stat-top"><span>Agentes ativos</span><span className="stat-icon purple">◇</span></div>
              <div className="stat-value">{agents.length}<span className="stat-caption">prontos para trabalhar</span></div>
              <div className="stat-foot"><span className="mini-avatar purple-bg">AI</span><span>Seus especialistas de IA</span></div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span>Tarefas concluídas</span><span className="stat-icon green">✓</span></div>
              <div className="stat-value">{completedCount}<span className="stat-caption">nesta sessão</span></div>
              <div className="stat-foot"><span className="stat-trend">↗</span><span>Resultados gerados com IA</span></div>
            </article>
            <article className="stat-card stat-card-accent">
              <div className="stat-top"><span>Modelo conectado</span><span className="stat-icon amber">✳</span></div>
              <div className="model-name">Claude <span>+ OpenRouter</span></div>
              <div className="stat-foot"><span className="connection-dot" /><span>Escolha por agente</span></div>
            </article>
          </section>

          <div className="section-heading">
            <div><h2>Distribuir uma tarefa</h2><p>Direcione seu pedido para o agente mais adequado.</p></div>
            <span className="section-step"><span>01</span> NOVA EXECUÇÃO</span>
          </div>

          <section className="dispatch-card">
            <form onSubmit={handleTaskSubmit}>
              <div className="dispatch-top">
                <div className="dispatch-title">
                  <span className="dispatch-icon">✳</span>
                  <div><strong>Nova tarefa</strong><small>Seu agente trabalhará com as instruções configuradas.</small></div>
                </div>
                <span className="dispatch-badge"><span /> {selectedAgent?.provider === "openrouter" ? "OPENROUTER API" : "CLAUDE API"}</span>
              </div>
              <label className="field-label" htmlFor="task-prompt">O que você precisa?</label>
              <textarea
                id="task-prompt"
                className="task-input"
                placeholder="Ex.: Revise este trecho de código e aponte possíveis falhas..."
                value={taskPrompt}
                onChange={(event) => setTaskPrompt(event.target.value)}
                maxLength={12000}
                rows={4}
                required
              />
              <div className="dispatch-bottom">
                <div className="agent-picker">
                  <label htmlFor="agent-select">ATRIBUIR PARA</label>
                  <select
                    id="agent-select"
                    value={selectedAgentId}
                    onChange={(event) => setSelectedAgentId(event.target.value)}
                    disabled={agents.length === 0 || isRunning}
                  >
                    {agents.length === 0 && <option value="">Cadastre um agente primeiro</option>}
                    {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} — {agent.specialty}</option>)}
                  </select>
                </div>
                <button className="button button-primary" type="submit" disabled={!selectedAgent || !taskPrompt.trim() || isRunning}>
                  {isRunning ? <><span className="spinner" /> Executando...</> : <>Executar tarefa <span>↗</span></>}
                </button>
              </div>
              {formError && <div className="notice notice-error" role="alert">{formError}</div>}
              {isRunning && <p className="running-note" role="status">O agente está processando seu pedido com {selectedAgent?.provider === "openrouter" ? "OpenRouter" : "Claude"}...</p>}
            </form>
          </section>

          <div className="lower-grid">
            <section className="panel agent-panel" id="agentes">
              <div className="panel-heading">
                <div><h2>Seus agentes</h2><p>Especialistas configurados para o seu fluxo.</p></div>
                <button className="text-button" type="button" onClick={() => setIsAddingAgent((current) => !current)}>
                  {isAddingAgent ? "Cancelar" : "+ Adicionar"}
                </button>
              </div>

              {isAddingAgent && (
                <form className="agent-form" onSubmit={handleAgentSubmit}>
                  <label>Nome<input value={agentName} onChange={(event) => setAgentName(event.target.value)} placeholder="Ex.: Analista de testes" maxLength={80} required /></label>
                  <label>Especialidade<input value={agentSpecialty} onChange={(event) => setAgentSpecialty(event.target.value)} placeholder="Ex.: Qualidade" maxLength={80} required /></label>
                  <label>Instruções<textarea value={agentInstructions} onChange={(event) => setAgentInstructions(event.target.value)} placeholder="Descreva como este agente deve trabalhar..." maxLength={6000} rows={3} required /></label>
                  <label>IA
                    <select
                      value={agentProvider}
                      onChange={(event) => {
                        if (isProvider(event.target.value)) setAgentProvider(event.target.value);
                      }}
                    >
                      <option value="anthropic">Claude (Anthropic)</option>
                      <option value="openrouter">OpenRouter</option>
                    </select>
                  </label>
                  <button className="button button-primary button-full" type="submit">Salvar agente</button>
                </form>
              )}

              <div className="agent-list">
                {agents.length === 0 && <div className="empty-state">Nenhum agente ainda. Adicione um especialista para começar.</div>}
                {agents.map((agent, index) => (
                  <article className="agent-row" key={agent.id}>
                    <div className={`agent-avatar agent-color-${index % 4}`}>{agent.name.slice(0, 1).toUpperCase()}</div>
                    <div className="agent-info"><strong>{agent.name}</strong><span>{agent.specialty}</span></div>
                    <label className="agent-provider-picker">
                      <span className="sr-only">IA de {agent.name}</span>
                      <select
                        aria-label={`IA de ${agent.name}`}
                        value={agent.provider}
                        disabled={isRunning}
                        onChange={(event) => {
                          if (isProvider(event.target.value)) updateAgentProvider(agent.id, event.target.value);
                        }}
                      >
                        <option value="anthropic">Claude</option>
                        <option value="openrouter">OpenRouter</option>
                      </select>
                    </label>
                    <span className="agent-status"><span /> Pronto</span>
                    <button className="icon-button" type="button" onClick={() => removeAgent(agent.id)} aria-label={`Remover ${agent.name}`} title="Remover agente">×</button>
                  </article>
                ))}
              </div>
              <div className="panel-footer"><span className="info-icon">i</span> Agentes usam o provedor de IA selecionado.</div>
            </section>

            <section className="panel task-panel" id="tarefas">
              <div className="panel-heading">
                <div><h2>Atividade recente</h2><p>Histórico salvo neste navegador.</p></div>
                <span className="activity-count">{tasks.length}</span>
              </div>
              {tasks.length === 0 ? (
                <div className="empty-activity">
                  <div className="empty-art">↗</div>
                  <strong>Ainda não há tarefas</strong>
                  <span>Quando distribuir um trabalho, ele aparecerá aqui.</span>
                </div>
              ) : (
                <div className="task-list">
                  {tasks.map((task) => (
                    <article className="task-row" key={task.id}>
                      <span className={`task-status ${task.status}`}>
                        {task.status === "running" ? <span className="spinner small" /> : task.status === "completed" ? "✓" : "!"}
                      </span>
                      <div className="task-info">
                        <strong>{task.title}</strong>
                        <span>{task.agentName} <i>·</i> {shortDate(task.createdAt)}</span>
                        {task.output && <details><summary>Ver resultado</summary><div className="task-output">{task.output}</div></details>}
                        {task.error && <details><summary>Ver erro</summary><div className="task-error">{task.error}</div></details>}
                      </div>
                      <span className={`task-tag ${task.status}`}>{task.status === "running" ? "Executando" : task.status === "completed" ? "Concluída" : "Falhou"}</span>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
          <footer className="page-footer"><span>cérebro<span className="brand-dot">.</span> <span className="footer-muted">Central de agentes open source</span></span><span>Seu histórico fica salvo no navegador.</span></footer>
        </div>
      </section>
    </main>
  );
}
