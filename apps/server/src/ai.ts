/**
 * Built-in AI diagram generator (Claude). Produces a DrawMind Diagram Spec via
 * structured outputs; the spec is then rendered by @drawmind/core with the
 * chosen style preset, icons and automatic layout.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { DRAWING_GUIDE, DiagramSpecSchema, type DiagramSpec } from "@drawmind/core";
import { config } from "./config.js";
import { resolveIcon, searchIcons } from "./icons.js";

let client: Anthropic | null = null;
function getClient() {
  // Credentials: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
  client ??= new Anthropic();
  return client;
}

export function aiStatus() {
  return {
    provider: "anthropic",
    model: config.aiModel,
    configured: !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE),
  };
}

const SYSTEM = `You are DrawMind's diagram designer. You turn requests into a DrawMind
Diagram Spec (JSON) that is rendered automatically. Answer only with the spec.

${DRAWING_GUIDE}

## Extra rules
- Write labels in the language of the user's request.
- Give every node an icon when the diagram is architectural, organizational or
  about products/services; skip icons for pure process flows unless helpful.
- Only use icon names you are confident exist (prefer lucide).
- When an existing diagram is provided, return the COMPLETE updated spec,
  keeping ids of unchanged nodes.`;

export class AiRefusalError extends Error {}

export class AiNotConfiguredError extends Error {}

export async function generateSpec(input: { prompt: string; style?: string; current?: DiagramSpec | null }): Promise<DiagramSpec> {
  const content = input.current?.nodes?.length
    ? `Existing diagram spec:\n\`\`\`json\n${JSON.stringify(input.current)}\n\`\`\`\n\nRequest: ${input.prompt}`
    : input.prompt;
  let c: Anthropic;
  try {
    c = getClient();
  } catch {
    throw new AiNotConfiguredError("AI is not configured: set ANTHROPIC_API_KEY on the server (or use your own agent over MCP).");
  }
  const response = await c.beta.messages
    .parse({
    model: config.aiModel,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: config.aiEffort, format: betaZodOutputFormat(DiagramSpecSchema) },
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
  })
    .catch((e: Error) => {
      if (/authentication method|api.?key/i.test(e.message))
        throw new AiNotConfiguredError("AI is not configured: set ANTHROPIC_API_KEY on the server (or use your own agent over MCP).");
      throw e;
    });
  if (response.stop_reason === "refusal") throw new AiRefusalError("The model declined the request.");
  const spec = response.parsed_output;
  if (!spec) throw new Error(response.stop_reason === "max_tokens" ? "The response was truncated (diagram too large)." : "Could not parse the model response.");
  if (input.style) spec.style = input.style;
  return fixIcons(spec);
}

/** Replace unknown icon names with the closest match (or drop them). */
export function fixIcons(spec: DiagramSpec): DiagramSpec {
  for (const n of spec.nodes) {
    if (!n.icon) continue;
    if (resolveIcon(n.icon)) continue;
    const name = n.icon.split(":").pop() ?? "";
    const hit = searchIcons(name.replace(/-/g, " "), { limit: 1 }).items[0];
    n.icon = hit ?? undefined;
  }
  return spec;
}
