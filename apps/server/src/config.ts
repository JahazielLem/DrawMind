import path from "node:path";

export const config = {
  port: Number(process.env.PORT ?? 3210),
  host: process.env.HOST ?? "0.0.0.0",
  dataDir: path.resolve(process.env.DATA_DIR ?? "./data"),
  /** directory with the built web app (served statically when present) */
  webDist: path.resolve(process.env.WEB_DIST ?? "../web/dist"),
  /** public URL of this instance (used in links returned to AI agents) */
  publicUrl: process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 3210}`,
  aiModel: process.env.DRAWMIND_AI_MODEL ?? "claude-opus-5-5",
  aiEffort: (process.env.DRAWMIND_AI_EFFORT ?? "medium") as "low" | "medium" | "high" | "xhigh" | "max",
  /** optional bearer token protecting the API + MCP endpoint */
  apiToken: process.env.DRAWMIND_TOKEN ?? "",
};
