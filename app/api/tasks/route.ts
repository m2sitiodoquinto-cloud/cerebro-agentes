import { NextResponse } from "next/server";

export const runtime = "nodejs";

type TaskRequest = {
  agent?: {
    name?: unknown;
    instructions?: unknown;
    provider?: unknown;
  };
  prompt?: unknown;
};

type Provider = "anthropic" | "openrouter";

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isProvider(value: unknown): value is Provider {
  return value === "anthropic" || value === "openrouter";
}

export async function POST(request: Request) {
  let body: TaskRequest;
  try {
    body = (await request.json()) as TaskRequest;
  } catch {
    return NextResponse.json({ error: "O corpo da solicitação não é um JSON válido." }, { status: 400 });
  }

  const name = body.agent?.name;
  const instructions = body.agent?.instructions;
  const prompt = body.prompt;
  const provider = body.agent?.provider ?? "anthropic";

  if (
    !isProvider(provider) ||
    !isText(name) ||
    !name.trim() ||
    name.length > 80 ||
    !isText(instructions) ||
    !instructions.trim() ||
    instructions.length > 6000 ||
    !isText(prompt) ||
    !prompt.trim() ||
    prompt.length > 12000
  ) {
    return NextResponse.json(
      { error: "Informe um agente e uma tarefa válidos (limite de 12.000 caracteres para a tarefa)." },
      { status: 400 },
    );
  }

  const apiKey = provider === "openrouter" ? process.env.OPENROUTER_API_KEY : process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          provider === "openrouter"
            ? "Configure OPENROUTER_API_KEY no arquivo .env.local para usar OpenRouter."
            : "Configure ANTHROPIC_API_KEY no arquivo .env.local para usar Claude.",
      },
      { status: 503 },
    );
  }

  const isOpenRouter = provider === "openrouter";
  const providerName = isOpenRouter ? "OpenRouter" : "Claude";
  let response: Response;
  try {
    response = await fetch(
      isOpenRouter ? "https://openrouter.ai/api/v1/chat/completions" : "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(isOpenRouter
            ? { authorization: `Bearer ${apiKey}` }
            : { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }),
        },
        body: JSON.stringify({
          model: isOpenRouter
            ? process.env.OPENROUTER_MODEL || "z-ai/glm-5.3:free"
            : process.env.ANTHROPIC_MODEL || "claude-sonnet-5-6",
          max_tokens: 8000,
          ...(isOpenRouter
            ? {
                messages: [
                  {
                    role: "system",
                    content: `Você é ${name.trim()}, um agente de IA. Siga estas instruções:\n\n${instructions.trim()}`,
                  },
                  { role: "user", content: prompt.trim() },
                ],
              }
            : {
                system: `Você é ${name.trim()}, um agente de IA. Siga estas instruções:\n\n${instructions.trim()}`,
                messages: [{ role: "user", content: prompt.trim() }],
              }),
        }),
        signal: AbortSignal.timeout(180_000),
      },
    );
  } catch (error) {
    console.error(`Falha ao conectar à API do ${providerName}:`, error);
    return NextResponse.json(
      { error: `Não foi possível conectar ao ${providerName}. Verifique a conexão e tente novamente.` },
      { status: 502 },
    );
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    console.error(`A API do ${providerName} retornou uma resposta que não é JSON.`);
    return NextResponse.json({ error: `A resposta do ${providerName} estava inválida. Tente novamente.` }, { status: 502 });
  }

  if (!response.ok) {
    const providerMessage =
      typeof result === "object" &&
      result !== null &&
      "error" in result &&
      typeof result.error === "object" &&
      result.error !== null &&
      "message" in result.error &&
      typeof result.error.message === "string"
        ? result.error.message
        : `A API do ${providerName} recusou a solicitação.`;

    console.error(`A API do ${providerName} recusou a tarefa:`, response.status, providerMessage);
    return NextResponse.json(
      { error: `${providerName} não conseguiu executar a tarefa (HTTP ${response.status}). Confira sua chave e tente novamente.` },
      { status: 502 },
    );
  }

  const truncated = isOpenRouter ? hasOpenRouterTokenLimit(result) : hasAnthropicTokenLimit(result);
  const output = isOpenRouter ? extractOpenRouterText(result) : extractAnthropicText(result);

  if (!output) {
    if (truncated) {
      const error = `A resposta do ${providerName} foi interrompida pelo limite de tokens e não retornou texto. Tente novamente.`;
      console.error(error);
      return NextResponse.json({ error }, { status: 502 });
    }

    console.error(`A API do ${providerName} retornou conteúdo sem texto.`);
    return NextResponse.json({ error: `${providerName} não retornou uma resposta em texto.` }, { status: 502 });
  }

  const finalOutput = truncated
    ? `${output}\n\n[AVISO: A resposta foi interrompida ao atingir o limite máximo de tokens.]`
    : output;
  return NextResponse.json({ output: finalOutput });
}

function hasAnthropicTokenLimit(result: unknown) {
  return (
    typeof result === "object" &&
    result !== null &&
    "stop_reason" in result &&
    result.stop_reason === "max_tokens"
  );
}

function hasOpenRouterTokenLimit(result: unknown) {
  if (typeof result !== "object" || result === null || !("choices" in result) || !Array.isArray(result.choices)) {
    return false;
  }
  const choice = result.choices[0];
  return typeof choice === "object" && choice !== null && "finish_reason" in choice && choice.finish_reason === "length";
}

function extractAnthropicText(result: unknown) {
  const content =
    typeof result === "object" && result !== null && "content" in result && Array.isArray(result.content)
      ? result.content
      : [];
  return content
    .filter(
      (block: unknown): block is { type: "text"; text: string } =>
        typeof block === "object" &&
        block !== null &&
        "type" in block &&
        block.type === "text" &&
        "text" in block &&
        typeof block.text === "string",
    )
    .map((block: { type: "text"; text: string }) => block.text)
    .join("\n\n")
    .trim();
}

function extractOpenRouterText(result: unknown) {
  if (typeof result !== "object" || result === null || !("choices" in result) || !Array.isArray(result.choices)) {
    return "";
  }
  const content = result.choices[0]?.message;
  if (typeof content !== "object" || content === null || !("content" in content)) return "";
  if (typeof content.content === "string") return content.content.trim();
  if (Array.isArray(content.content)) {
    return content.content
      .filter(
        (block: unknown): block is { type: "text"; text: string } =>
          typeof block === "object" &&
          block !== null &&
          "type" in block &&
          block.type === "text" &&
          "text" in block &&
          typeof block.text === "string",
      )
      .map((block: { type: "text"; text: string }) => block.text)
      .join("\n\n")
      .trim();
  }
  return "";
}
