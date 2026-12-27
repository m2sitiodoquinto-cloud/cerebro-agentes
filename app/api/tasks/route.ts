import { NextResponse } from "next/server";

export const runtime = "nodejs";

type TaskRequest = {
  agent?: {
    name?: unknown;
    instructions?: unknown;
  };
  prompt?: unknown;
};

function isText(value: unknown): value is string {
  return typeof value === "string";
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Configure ANTHROPIC_API_KEY no arquivo .env.local para usar Claude." },
      { status: 503 },
    );
  }

  let body: TaskRequest;
  try {
    body = (await request.json()) as TaskRequest;
  } catch {
    return NextResponse.json({ error: "O corpo da solicitação não é um JSON válido." }, { status: 400 });
  }

  const name = body.agent?.name;
  const instructions = body.agent?.instructions;
  const prompt = body.prompt;

  if (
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

  let response: Response;
  try {
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
        max_tokens: 2048,
        system: `Você é ${name.trim()}, um agente de IA. Siga estas instruções:\n\n${instructions.trim()}`,
        messages: [{ role: "user", content: prompt.trim() }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    console.error("Falha ao conectar à API da Anthropic:", error);
    return NextResponse.json(
      { error: "Não foi possível conectar à Claude. Verifique a conexão e tente novamente." },
      { status: 502 },
    );
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    console.error("A API da Anthropic retornou uma resposta que não é JSON.");
    return NextResponse.json({ error: "A resposta da Claude estava inválida. Tente novamente." }, { status: 502 });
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
        : "A API da Claude recusou a solicitação.";

    console.error("A API da Anthropic recusou a tarefa:", response.status, providerMessage);
    return NextResponse.json(
      { error: `A Claude não conseguiu executar a tarefa (HTTP ${response.status}). Confira sua chave e tente novamente.` },
      { status: 502 },
    );
  }

  const content =
    typeof result === "object" && result !== null && "content" in result && Array.isArray(result.content)
      ? result.content
      : [];
  const output = content
    .filter(
      (block): block is { type: "text"; text: string } =>
        typeof block === "object" &&
        block !== null &&
        "type" in block &&
        block.type === "text" &&
        "text" in block &&
        typeof block.text === "string",
    )
    .map((block) => block.text)
    .join("\n\n")
    .trim();

  if (!output) {
    console.error("A API da Anthropic retornou conteúdo sem texto.");
    return NextResponse.json({ error: "A Claude não retornou uma resposta em texto." }, { status: 502 });
  }

  return NextResponse.json({ output });
}
