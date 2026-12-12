/**
 * Diagrams from code: turn infrastructure and project files into a DrawMind spec.
 *
 * Supported sources:
 * - Docker Compose (`docker-compose.yml`, `compose.yaml`): services, ports, dependencies, networks, volumes.
 * - Terraform (`*.tf`): resources, data sources and modules, linked by their references, grouped by VPC.
 * - npm (`package.json`, one or many): workspace packages, their internal dependencies and notable libraries.
 *
 * Parsing is best-effort and offline; the result is an ordinary spec, so it is
 * styled, laid out and editable like any other diagram.
 */
import { parse as parseYaml } from "yaml";
import type { DiagramSpec, DiagramNode, DiagramEdge, DiagramGroup } from "./spec.js";

export type CodeSourceKind = "compose" | "terraform" | "npm";
export interface CodeFile {
  /** file name or relative path (used to detect the kind) */
  name: string;
  content: string;
}
export interface CodeImportResult {
  kind: CodeSourceKind;
  spec: DiagramSpec;
  /** short summary such as "5 services, 2 volumes" */
  summary: string;
  warnings: string[];
}

const base = (p: string) => p.replace(/\\/g, "/").split("/").pop() ?? p;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "n";

/** Which kind of source a file is, or null. */
export function detectCodeKind(f: CodeFile): CodeSourceKind | null {
  const n = base(f.name).toLowerCase();
  if (/^(docker-)?compose(\.[\w-]+)?\.ya?ml$/.test(n)) return "compose";
  if (n.endsWith(".tf")) return "terraform";
  if (n === "package.json") return "npm";
  const c = f.content.trimStart();
  if (/^\s*services\s*:/m.test(c) && /^\s{2,}\S+\s*:\s*$/m.test(c)) return "compose";
  if (/^\s*(resource|module)\s+"/m.test(c)) return "terraform";
  if (c.startsWith("{") && /"(dependencies|devDependencies|workspaces)"\s*:/.test(c)) return "npm";
  return null;
}

/** Group files by kind and convert each kind found. */
export function diagramsFromCode(files: CodeFile[]): CodeImportResult[] {
  const byKind = new Map<CodeSourceKind, CodeFile[]>();
  for (const f of files) {
    const k = detectCodeKind(f);
    if (k) byKind.set(k, [...(byKind.get(k) ?? []), f]);
  }
  const out: CodeImportResult[] = [];
  for (const [kind, fs] of byKind) {
    try {
      const r = kind === "compose" ? fromCompose(fs) : kind === "terraform" ? fromTerraform(fs) : fromNpm(fs);
      if (r.spec.nodes.length) out.push(r);
    } catch (e) {
      out.push({ kind, spec: { nodes: [], edges: [] }, summary: "could not be read", warnings: [(e as Error).message] });
    }
  }
  return out;
}

/** Convert one kind (or autodetect it from the first file). */
export function diagramFromCode(files: CodeFile[], kind?: CodeSourceKind): CodeImportResult {
  const all = diagramsFromCode(files);
  const r = kind ? all.find((x) => x.kind === kind) : all[0];
  if (!r) throw new Error("No Docker Compose, Terraform or package.json content found.");
  if (!r.spec.nodes.length) throw new Error(r.warnings[0] ?? "Nothing to draw.");
  return r;
}

// ------------------------------------------------------------------ icons ---

/** Keyword → icon, checked in order against image / type / package names. */
const TECH_ICONS: [RegExp, string][] = [
  [/postgres|postgis|timescale/, "logos:postgresql"],
  [/mariadb/, "logos:mariadb-icon"],
  [/mysql/, "logos:mysql-icon"],
  [/mongo/, "logos:mongodb-icon"],
  [/redis|valkey|keydb/, "logos:redis"],
  [/memcache/, "logos:memcached"],
  [/rabbitmq/, "logos:rabbitmq-icon"],
  [/kafka|redpanda/, "logos:kafka-icon"],
  [/elasticsearch|opensearch/, "logos:elasticsearch"],
  [/grafana/, "logos:grafana"],
  [/prometheus/, "logos:prometheus"],
  [/traefik/, "logos:traefik-proxy-icon"],
  [/nginx/, "logos:nginx"],
  [/sentry/, "logos:sentry-icon"],
  [/jenkins/, "logos:jenkins"],
  [/gitlab/, "logos:gitlab-icon"],
  [/vault/, "logos:vault-icon"],
  [/consul/, "logos:consul"],
  [/sqlite/, "logos:sqlite"],
  [/minio|s3/, "lucide:archive"],
  [/keycloak|authelia|authentik|oauth|auth/, "lucide:shield-check"],
  [/mailhog|mailpit|smtp|postfix/, "lucide:mail"],
  [/caddy|haproxy|envoy|proxy|gateway/, "lucide:network"],
  [/node|bun|deno/, "logos:nodejs-icon"],
  [/python|django|flask|fastapi|uvicorn/, "logos:python"],
  [/php|laravel|wordpress/, "logos:php"],
  [/golang|^go$/, "logos:go"],
  [/openjdk|java|spring|tomcat/, "logos:java"],
  [/dotnet|aspnet/, "logos:dotnet"],
  [/rust/, "logos:rust"],
  [/ruby|rails/, "logos:rails"],
];
const techIcon = (s: string) => TECH_ICONS.find(([re]) => re.test(s.toLowerCase()))?.[1];

// --------------------------------------------------------- docker compose ---

const DB_RE = /postgres|mysql|mariadb|mongo|redis|valkey|memcache|elasticsearch|opensearch|sqlite|cassandra|clickhouse|minio/;
const PROXY_RE = /nginx|traefik|caddy|haproxy|envoy/;

function fromCompose(files: CodeFile[]): CodeImportResult {
  const services: Record<string, any> = {};
  const volumes = new Set<string>();
  const networks = new Set<string>();
  const warnings: string[] = [];
  for (const f of files) {
    const doc = parseYaml(f.content) ?? {};
    Object.assign(services, doc.services ?? {});
    for (const v of Object.keys(doc.volumes ?? {})) volumes.add(v);
    for (const n of Object.keys(doc.networks ?? {})) networks.add(n);
  }
  const names = Object.keys(services);
  if (!names.length) throw new Error("The compose file has no services.");
  const id = (n: string) => `svc_${slug(n)}`;
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const groups: DiagramGroup[] = [];
  const edgeKeys = new Set<string>();
  const addEdge = (e: DiagramEdge) => {
    const k = `${e.from}>${e.to}`;
    if (e.from === e.to || edgeKeys.has(k)) return;
    edgeKeys.add(k);
    edges.push(e);
  };
  const useGroups = networks.size > 1;
  const published: { svc: string; ports: string[] }[] = [];

  for (const name of names) {
    const s = services[name] ?? {};
    const image = typeof s.image === "string" ? s.image.replace(/@sha256:.*/, "") : "";
    const imageName = image.split("/").pop()?.split(":")[0] ?? "";
    const build = typeof s.build === "string" ? s.build : s.build?.context;
    const what = `${imageName} ${name}`;
    const ports: string[] = (s.ports ?? []).map((p: any) => {
      if (typeof p === "object") return `${p.published ?? "?"}→${p.target}`;
      const parts = String(p).split(":");
      return parts.length > 1 ? `${parts[parts.length - 2]}→${parts[parts.length - 1]}` : String(p);
    });
    if (ports.length) published.push({ svc: id(name), ports });
    const serviceNets = Array.isArray(s.networks) ? s.networks : Object.keys(s.networks ?? {});
    const isDb = DB_RE.test(what.toLowerCase());
    nodes.push({
      id: id(name),
      label: name,
      sublabel: image ? image.split("/").pop() : build ? `build: ${build}` : undefined,
      detail: [ports.length ? `ports ${ports.join(", ")}` : "", s.deploy?.replicas ? `×${s.deploy.replicas}` : ""].filter(Boolean).join(" · ") || undefined,
      icon: techIcon(what) ?? (build ? "lucide:box" : "logos:docker-icon"),
      variant: PROXY_RE.test(what.toLowerCase()) ? "primary" : isDb ? "accent" : undefined,
      group: useGroups && serviceNets.length ? `net_${slug(serviceNets[0])}` : undefined,
    });
  }
  // dependencies
  for (const name of names) {
    const s = services[name] ?? {};
    const deps = Array.isArray(s.depends_on) ? s.depends_on : Object.keys(s.depends_on ?? {});
    for (const d of deps) if (services[d]) addEdge({ from: id(name), to: id(d) });
    for (const l of s.links ?? []) {
      const target = String(l).split(":")[0];
      if (services[target]) addEdge({ from: id(name), to: id(target), style: "dashed" });
    }
    // hostnames of other services mentioned in the environment (DATABASE_URL=postgres://db:5432 …)
    const env = Array.isArray(s.environment) ? s.environment.join("\n") : Object.entries(s.environment ?? {}).map(([k, v]) => `${k}=${v}`).join("\n");
    for (const other of names) {
      if (other === name) continue;
      const re = new RegExp(`(//|@|=|\\b)${other.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(:\\d+|/|\\b)`);
      if (env && re.test(env) && !edgeKeys.has(`${id(name)}>${id(other)}`)) addEdge({ from: id(name), to: id(other), style: "dashed", label: "env" });
    }
    // named volumes
    const vols: string[] = (s.volumes ?? []).map((v: any) => (typeof v === "object" ? v.source : String(v).split(":")[0])).filter((v: string) => volumes.has(v));
    for (const v of vols) addEdge({ from: id(name), to: `vol_${slug(v)}`, style: "dotted", arrow: "none" });
  }
  for (const v of volumes) {
    if (!edges.some((e) => e.to === `vol_${slug(v)}`)) continue;
    nodes.push({ id: `vol_${slug(v)}`, label: v, sublabel: "volume", icon: "lucide:hard-drive", variant: "muted" });
  }
  if (useGroups) for (const n of networks) if (nodes.some((x) => x.group === `net_${slug(n)}`)) groups.push({ id: `net_${slug(n)}`, label: n, sublabel: "network" });
  // entry points
  if (published.length) {
    nodes.unshift({ id: "clients", label: "Clients", sublabel: "Host / internet", icon: "lucide:users", variant: "muted" });
    for (const p of published) addEdge({ from: "clients", to: p.svc, label: p.ports.map((x) => x.split("→")[0]).join(", ") });
  }
  if (names.length > 20) warnings.push(`${names.length} services: consider splitting the diagram.`);
  const vcount = nodes.filter((n) => n.id.startsWith("vol_")).length;
  return {
    kind: "compose",
    spec: { title: "Docker Compose", direction: "TB", nodes, edges, groups },
    summary: `${names.length} service${names.length === 1 ? "" : "s"}${vcount ? `, ${vcount} volume${vcount === 1 ? "" : "s"}` : ""}`,
    warnings,
  };
}

// -------------------------------------------------------------- terraform ---

const TF_TYPES: Record<string, [string, string]> = {
  aws_instance: ["EC2 instance", "logos:aws-ec2"],
  aws_launch_template: ["Launch template", "logos:aws-ec2"],
  aws_autoscaling_group: ["Auto Scaling group", "logos:aws-ec2"],
  aws_db_instance: ["RDS database", "logos:aws-rds"],
  aws_rds_cluster: ["Aurora cluster", "logos:aws-rds"],
  aws_s3_bucket: ["S3 bucket", "logos:aws-s3"],
  aws_lambda_function: ["Lambda function", "logos:aws-lambda"],
  aws_api_gateway_rest_api: ["API Gateway", "logos:aws-api-gateway"],
  aws_apigatewayv2_api: ["API Gateway", "logos:aws-api-gateway"],
  aws_cloudfront_distribution: ["CloudFront", "logos:aws-cloudfront"],
  aws_dynamodb_table: ["DynamoDB table", "logos:aws-dynamodb"],
  aws_sqs_queue: ["SQS queue", "logos:aws-sqs"],
  aws_sns_topic: ["SNS topic", "logos:aws-sns"],
  aws_ecs_cluster: ["ECS cluster", "logos:aws-ecs"],
  aws_ecs_service: ["ECS service", "logos:aws-ecs"],
  aws_eks_cluster: ["EKS cluster", "logos:aws-eks"],
  aws_iam_role: ["IAM role", "logos:aws-iam"],
  aws_lb: ["Load balancer", "lucide:network"],
  aws_alb: ["Load balancer", "lucide:network"],
  aws_lb_listener: ["LB listener", "lucide:radio-receiver"],
  aws_lb_target_group: ["Target group", "lucide:target"],
  aws_subnet: ["Subnet", "lucide:network"],
  aws_security_group: ["Security group", "lucide:shield"],
  aws_internet_gateway: ["Internet gateway", "lucide:globe"],
  aws_nat_gateway: ["NAT gateway", "lucide:arrow-right-left"],
  aws_route53_zone: ["Route 53 zone", "lucide:globe"],
  aws_elasticache_cluster: ["ElastiCache", "logos:redis"],
  google_compute_instance: ["Compute instance", "logos:google-cloud"],
  google_cloud_run_service: ["Cloud Run", "logos:google-cloud-run"],
  google_cloud_run_v2_service: ["Cloud Run", "logos:google-cloud-run"],
  google_cloudfunctions_function: ["Cloud Function", "logos:google-cloud-functions"],
  google_sql_database_instance: ["Cloud SQL", "logos:google-cloud"],
  google_storage_bucket: ["Storage bucket", "logos:google-cloud"],
  azurerm_linux_virtual_machine: ["Virtual machine", "logos:microsoft-azure"],
  azurerm_kubernetes_cluster: ["AKS cluster", "logos:microsoft-azure"],
  azurerm_storage_account: ["Storage account", "logos:microsoft-azure"],
  kubernetes_deployment: ["Deployment", "logos:kubernetes"],
  kubernetes_service: ["Service", "logos:kubernetes"],
  docker_container: ["Container", "logos:docker-icon"],
};
/** Wiring resources that clutter a diagram. */
const TF_GLUE = /(_association|_attachment|_policy|_rule|_route|_route_table|_version|_acl|_permission|_lifecycle.*|_public_access_block|_ownership_controls|_server_side_encryption.*|_iam_member|_iam_binding|random_\w+|null_resource|time_\w+|_key_pair|_eip|_ingress|_egress)$/;
const TF_GROUP = /^(aws_vpc|google_compute_network|azurerm_virtual_network)$/;
const TF_SUBNET = /^(aws_subnet|google_compute_subnetwork|azurerm_subnet)$/;

interface TfBlock {
  kind: "resource" | "data" | "module";
  type: string;
  name: string;
  addr: string;
  body: string;
}

function tfBlocks(src: string): TfBlock[] {
  // drop comments so braces and references in them are ignored
  const text = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"])(#|\/\/).*$/gm, "$1");
  const out: TfBlock[] = [];
  const re = /^\s*(resource|data|module)\s+"([^"]+)"(?:\s+"([^"]+)")?\s*\{/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let depth = 1;
    let i = re.lastIndex;
    let inStr = false;
    for (; i < text.length && depth; i++) {
      const ch = text[i];
      if (ch === '"' && text[i - 1] !== "\\") inStr = !inStr;
      else if (!inStr && ch === "{") depth++;
      else if (!inStr && ch === "}") depth--;
    }
    const kind = m[1] as TfBlock["kind"];
    const type = kind === "module" ? "module" : m[2];
    const name = kind === "module" ? m[2] : (m[3] ?? m[2]);
    const addr = kind === "module" ? `module.${name}` : kind === "data" ? `data.${type}.${name}` : `${type}.${name}`;
    out.push({ kind, type, name, addr, body: text.slice(re.lastIndex, i - 1) });
    re.lastIndex = i;
  }
  return out;
}

function tfLabel(b: TfBlock): [string, string] {
  if (b.kind === "module") {
    const src = /source\s*=\s*"([^"]+)"/.exec(b.body)?.[1] ?? "";
    return [`Module${src ? ` · ${src.split("/").slice(-2).join("/")}` : ""}`, "logos:terraform-icon"];
  }
  const known = TF_TYPES[b.type];
  const provider = b.type.split("_")[0];
  const pretty = b.type.split("_").slice(1).join(" ");
  const fallbackIcon = provider === "aws" ? "logos:aws" : provider === "google" ? "logos:google-cloud" : provider === "azurerm" ? "logos:microsoft-azure" : techIcon(b.type) ?? "lucide:box";
  const label = known?.[0] ?? pretty.charAt(0).toUpperCase() + pretty.slice(1);
  return [`${b.kind === "data" ? "data · " : ""}${label}`, known?.[1] ?? fallbackIcon];
}

function fromTerraform(files: CodeFile[]): CodeImportResult {
  const blocks = files.flatMap((f) => tfBlocks(f.content));
  if (!blocks.length) throw new Error("No Terraform resources or modules found.");
  const byAddr = new Map(blocks.map((b) => [b.addr, b]));
  const refsOf = (b: TfBlock) => {
    const found = new Set<string>();
    const re = /\b(module\.[\w-]+|data\.[a-z0-9_]+\.[\w-]+|[a-z][a-z0-9]*_[a-z0-9_]+\.[\w-]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(b.body))) if (byAddr.has(m[1]) && m[1] !== b.addr) found.add(m[1]);
    return [...found];
  };
  const refs = new Map(blocks.map((b) => [b.addr, refsOf(b)]));
  const warnings: string[] = [];

  // network containers: VPCs become groups; resources reach them directly or through a subnet / security group
  const groupBlocks = blocks.filter((b) => TF_GROUP.test(b.type));
  const groupOf = (addr: string, seen = new Set<string>()): string | undefined => {
    if (seen.has(addr)) return undefined;
    seen.add(addr);
    for (const r of refs.get(addr) ?? []) {
      const rb = byAddr.get(r)!;
      if (TF_GROUP.test(rb.type)) return r;
    }
    for (const r of refs.get(addr) ?? []) {
      const rb = byAddr.get(r)!;
      if (TF_SUBNET.test(rb.type) || /security_group$/.test(rb.type)) {
        const g = groupOf(r, seen);
        if (g) return g;
      }
    }
    return undefined;
  };

  const skipped = blocks.filter((b) => TF_GLUE.test(b.type) || TF_GROUP.test(b.type));
  let shown = blocks.filter((b) => !skipped.includes(b));
  // big configurations: drop subnets / security groups / data sources first
  if (shown.length > 24) shown = shown.filter((b) => !TF_SUBNET.test(b.type) && !/security_group$/.test(b.type) && b.kind !== "data");
  if (shown.length > 30) warnings.push(`${shown.length} resources: consider importing one module at a time.`);
  const shownSet = new Set(shown.map((b) => b.addr));
  const id = (addr: string) => `tf_${slug(addr)}`;

  const nodes: DiagramNode[] = shown.map((b) => {
    const [sub, icon] = tfLabel(b);
    const g = groupOf(b.addr);
    return {
      id: id(b.addr),
      label: b.name,
      sublabel: sub,
      icon,
      variant: b.kind === "data" ? "muted" : /lb$|alb$|api_gateway|apigateway|cloudfront|_lb$/.test(b.type) ? "primary" : /db_|rds|sql|dynamodb|bucket|storage|elasticache/.test(b.type) ? "accent" : undefined,
      group: g ? id(g) : undefined,
    };
  });
  // references → edges; follow through hidden blocks so glue does not break the chain
  const edges: DiagramEdge[] = [];
  const keys = new Set<string>();
  const reach = (addr: string, seen = new Set<string>()): string[] => {
    if (seen.has(addr)) return [];
    seen.add(addr);
    return (refs.get(addr) ?? []).flatMap((r) => (shownSet.has(r) ? [r] : TF_GROUP.test(byAddr.get(r)!.type) ? [] : reach(r, seen)));
  };
  for (const b of shown) {
    for (const r of reach(b.addr)) {
      const k = `${b.addr}>${r}`;
      if (keys.has(k)) continue;
      keys.add(k);
      edges.push({ from: id(b.addr), to: id(r), style: byAddr.get(r)!.kind === "data" ? "dashed" : undefined });
    }
  }
  const groups: DiagramGroup[] = groupBlocks
    .filter((g) => nodes.some((n) => n.group === id(g.addr)))
    .map((g) => ({ id: id(g.addr), label: g.name, sublabel: tfLabel(g)[0] === "Vpc" ? "VPC" : tfLabel(g)[0] }));
  const resources = blocks.filter((b) => b.kind === "resource").length;
  const modules = blocks.filter((b) => b.kind === "module").length;
  return {
    kind: "terraform",
    spec: { title: "Terraform", direction: "TB", nodes, edges, groups },
    summary: `${resources} resource${resources === 1 ? "" : "s"}${modules ? `, ${modules} module${modules === 1 ? "" : "s"}` : ""}${skipped.length ? ` (${skipped.length} wiring hidden)` : ""}`,
    warnings,
  };
}

// -------------------------------------------------------------------- npm ---

/** Libraries worth drawing, by category. */
const NPM_NOTABLE: [RegExp, string, string][] = [
  [/^(react|react-dom)$/, "React", "logos:react"],
  [/^next$/, "Next.js", "logos:nextjs-icon"],
  [/^vue$/, "Vue", "logos:vue"],
  [/^@angular\/core$/, "Angular", "logos:angular-icon"],
  [/^svelte$|^@sveltejs\/kit$/, "Svelte", "logos:svelte-icon"],
  [/^vite$/, "Vite", "logos:vite"],
  [/^electron$/, "Electron", "logos:electron"],
  [/^express$/, "Express", "logos:express"],
  [/^fastify$/, "Fastify", "logos:fastify-icon"],
  [/^@nestjs\/core$/, "NestJS", "logos:nestjs"],
  [/^koa$/, "Koa", "lucide:server"],
  [/^hono$/, "Hono", "lucide:server"],
  [/^(graphql|@apollo\/server|apollo-server)$/, "GraphQL", "logos:graphql"],
  [/^(@prisma\/client|prisma)$/, "Prisma", "logos:prisma"],
  [/^(typeorm|sequelize|drizzle-orm|knex|mongoose)$/, "ORM", "lucide:database"],
  [/^(pg|postgres)$/, "PostgreSQL", "logos:postgresql"],
  [/^(mysql2?|mariadb)$/, "MySQL", "logos:mysql-icon"],
  [/^(better-sqlite3|sqlite3?)$/, "SQLite", "logos:sqlite"],
  [/^(mongodb)$/, "MongoDB", "logos:mongodb-icon"],
  [/^(redis|ioredis)$/, "Redis", "logos:redis"],
  [/^(kafkajs)$/, "Kafka", "logos:kafka-icon"],
  [/^(amqplib)$/, "RabbitMQ", "logos:rabbitmq-icon"],
  [/^@anthropic-ai\/sdk$/, "Claude API", "lucide:sparkles"],
  [/^openai$/, "OpenAI API", "lucide:sparkles"],
  [/^@modelcontextprotocol\/sdk$/, "MCP", "lucide:plug"],
  [/^(socket\.io|ws)$/, "WebSockets", "lucide:radio"],
  [/^(stripe)$/, "Stripe", "lucide:credit-card"],
  [/^(@aws-sdk\/.+|aws-sdk)$/, "AWS SDK", "logos:aws"],
  [/^(firebase|firebase-admin)$/, "Firebase", "logos:firebase"],
  [/^(@supabase\/supabase-js)$/, "Supabase", "logos:supabase-icon"],
  [/^(simple-git|isomorphic-git)$/, "Git", "logos:git-icon"],
  [/^(tailwindcss)$/, "Tailwind", "logos:tailwindcss-icon"],
  [/^(@excalidraw\/excalidraw)$/, "Canvas engine", "lucide:pen-tool"],
];

function fromNpm(files: CodeFile[]): CodeImportResult {
  const pkgs = files
    .map((f) => {
      try {
        return { path: f.name, json: JSON.parse(f.content) };
      } catch {
        return null;
      }
    })
    .filter((p): p is { path: string; json: any } => !!p?.json);
  if (!pkgs.length) throw new Error("package.json could not be parsed.");
  const warnings: string[] = [];
  // a root with workspaces only describes the others: skip it when its packages are present
  const members = pkgs.filter((p) => !(p.json.workspaces && pkgs.length > 1 && !p.json.dependencies));
  const internalNames = new Set(members.map((p) => p.json.name).filter(Boolean));
  const id = (n: string) => `pkg_${slug(n)}`;
  const libId = (n: string) => `lib_${slug(n)}`;
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const libs = new Map<string, { label: string; icon: string; users: Set<string> }>();
  for (const p of members) {
    const name = p.json.name ?? base(p.path.replace(/\/package\.json$/i, "")) ?? "app";
    const deps = { ...(p.json.dependencies ?? {}), ...(p.json.peerDependencies ?? {}) };
    const dev = p.json.devDependencies ?? {};
    const all = { ...deps, ...dev };
    const notable: string[] = [];
    for (const dep of Object.keys(deps)) {
      if (internalNames.has(dep)) continue;
      const hit = NPM_NOTABLE.find(([re]) => re.test(dep));
      if (!hit) continue;
      const lib = libs.get(hit[1]) ?? { label: hit[1], icon: hit[2], users: new Set<string>() };
      lib.users.add(id(name));
      libs.set(hit[1], lib);
      notable.push(hit[1]);
    }
    const kind = p.json.bin ? "CLI" : deps.react || deps.vue || deps.svelte || dev.vite ? "Web app" : deps.fastify || deps.express || deps.koa || deps.hono ? "Server" : p.json.main || p.json.exports ? "Library" : "Package";
    nodes.push({
      id: id(name),
      label: name,
      sublabel: [kind, p.json.version ? `v${p.json.version}` : ""].filter(Boolean).join(" · "),
      detail: [`${Object.keys(deps).length} deps`, dev.typescript || all.typescript ? "TypeScript" : ""].filter(Boolean).join(" · "),
      icon: dev.typescript || deps.typescript ? "logos:typescript-icon" : "logos:nodejs-icon",
      variant: kind === "Web app" || kind === "Server" ? "primary" : undefined,
      group: members.length > 1 ? "workspace" : undefined,
    });
    // internal dependencies (workspace packages)
    for (const dep of Object.keys(all)) if (internalNames.has(dep) && dep !== name) edges.push({ from: id(name), to: id(dep) });
  }
  // notable libraries, most used first, capped
  const libList = [...libs.values()].sort((a, b) => b.users.size - a.users.size).slice(0, 12);
  if (libs.size > libList.length) warnings.push(`${libs.size - libList.length} more notable libraries not drawn.`);
  for (const l of libList) {
    nodes.push({ id: libId(l.label), label: l.label, icon: l.icon, shape: "icon", variant: "muted", group: "libs" });
    for (const u of l.users) edges.push({ from: u, to: libId(l.label), style: "dashed" });
  }
  const groups: DiagramGroup[] = [];
  if (members.length > 1) groups.push({ id: "workspace", label: pkgs.find((p) => p.json.workspaces)?.json.name ?? "Workspace", sublabel: "packages" });
  if (libList.length) groups.push({ id: "libs", label: "Libraries & services", variant: "muted" });
  return {
    kind: "npm",
    spec: { title: members.length > 1 ? "Project packages" : (members[0].json.name ?? "Package"), direction: "TB", nodes, edges, groups },
    summary: `${members.length} package${members.length === 1 ? "" : "s"}, ${libList.length} librar${libList.length === 1 ? "y" : "ies"}`,
    warnings,
  };
}
