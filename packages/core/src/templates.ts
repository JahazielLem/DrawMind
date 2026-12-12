/**
 * Starter diagrams. They are plain specs, so they render in any style preset
 * and agents can use them as a starting point (MCP `list_templates`).
 */
import type { DiagramSpec } from "./spec.js";

export interface Template {
  id: string;
  name: string;
  category: "Architecture" | "Process" | "Organization" | "Security" | "Product";
  description: string;
  spec: DiagramSpec;
}

export const TEMPLATES: Template[] = [
  {
    id: "web-architecture",
    name: "Web app architecture",
    category: "Architecture",
    description: "Clients, edge, services and data stores inside a cloud boundary.",
    spec: {
      title: "Web application",
      direction: "TB",
      groups: [{ id: "cloud", label: "Cloud", sublabel: "VPC" }],
      nodes: [
        { id: "users", label: "Users", sublabel: "Web & mobile", icon: "lucide:users", variant: "muted" },
        { id: "cdn", label: "CDN / WAF", icon: "lucide:shield", group: "cloud" },
        { id: "api", label: "API Gateway", sublabel: "Auth, rate limits", icon: "lucide:network", variant: "primary", group: "cloud" },
        { id: "app", label: "App service", sublabel: "Business logic", icon: "lucide:server", group: "cloud" },
        { id: "worker", label: "Workers", sublabel: "Async jobs", icon: "lucide:cpu", group: "cloud" },
        { id: "db", label: "Database", sublabel: "PostgreSQL", icon: "lucide:database", group: "cloud" },
        { id: "queue", label: "Queue", icon: "lucide:list-ordered", group: "cloud" },
      ],
      edges: [
        { from: "users", to: "cdn", label: "HTTPS" },
        { from: "cdn", to: "api" },
        { from: "api", to: "app" },
        { from: "app", to: "db" },
        { from: "app", to: "queue", style: "dashed" },
        { from: "queue", to: "worker", style: "dashed" },
      ],
    },
  },
  {
    id: "microservices",
    name: "Microservices",
    category: "Architecture",
    description: "Gateway in front of independent services, each with its own data, plus an event bus.",
    spec: {
      title: "Microservices",
      direction: "TB",
      nodes: [
        { id: "gw", label: "API Gateway", icon: "lucide:network", variant: "primary" },
        { id: "users", label: "Users service", icon: "lucide:user" },
        { id: "orders", label: "Orders service", icon: "lucide:shopping-cart" },
        { id: "billing", label: "Billing service", icon: "lucide:credit-card" },
        { id: "bus", label: "Event bus", sublabel: "Kafka", icon: "lucide:radio-tower", variant: "accent" },
        { id: "udb", label: "Users DB", icon: "lucide:database", variant: "muted" },
        { id: "odb", label: "Orders DB", icon: "lucide:database", variant: "muted" },
        { id: "bdb", label: "Billing DB", icon: "lucide:database", variant: "muted" },
      ],
      edges: [
        { from: "gw", to: "users" },
        { from: "gw", to: "orders" },
        { from: "gw", to: "billing" },
        { from: "users", to: "udb" },
        { from: "orders", to: "odb" },
        { from: "billing", to: "bdb" },
        { from: "orders", to: "bus", style: "dashed", label: "events" },
        { from: "bus", to: "billing", style: "dashed" },
      ],
    },
  },
  {
    id: "data-pipeline",
    name: "Data pipeline",
    category: "Architecture",
    description: "Sources → ingestion → processing → storage → analytics, left to right.",
    spec: {
      title: "Data pipeline",
      direction: "LR",
      nodes: [
        { id: "src", label: "Sources", sublabel: "Apps, APIs, files", icon: "lucide:plug", variant: "muted" },
        { id: "ingest", label: "Ingestion", sublabel: "Streaming", icon: "lucide:download" },
        { id: "proc", label: "Processing", sublabel: "Clean & enrich", icon: "lucide:cog", variant: "primary" },
        { id: "lake", label: "Data lake", icon: "lucide:hard-drive" },
        { id: "dw", label: "Warehouse", icon: "lucide:database" },
        { id: "bi", label: "Dashboards", icon: "lucide:chart-bar", variant: "accent" },
      ],
      edges: [
        { from: "src", to: "ingest" },
        { from: "ingest", to: "proc" },
        { from: "proc", to: "lake" },
        { from: "proc", to: "dw" },
        { from: "dw", to: "bi" },
      ],
    },
  },
  {
    id: "cicd",
    name: "CI/CD pipeline",
    category: "Process",
    description: "Commit to production with tests, build, staging and approval gates.",
    spec: {
      title: "CI/CD pipeline",
      direction: "LR",
      nodes: [
        { id: "commit", label: "Commit", icon: "lucide:git-commit-horizontal", variant: "muted" },
        { id: "test", label: "Test", icon: "lucide:flask-conical" },
        { id: "build", label: "Build image", icon: "lucide:package" },
        { id: "staging", label: "Staging", icon: "lucide:server" },
        { id: "approve", label: "Approve?", shape: "diamond", variant: "highlight" },
        { id: "prod", label: "Production", icon: "lucide:rocket", variant: "success" },
      ],
      edges: [
        { from: "commit", to: "test" },
        { from: "test", to: "build" },
        { from: "build", to: "staging" },
        { from: "staging", to: "approve" },
        { from: "approve", to: "prod", label: "yes" },
      ],
    },
  },
  {
    id: "login-flow",
    name: "Login flow",
    category: "Process",
    description: "Decision flow with MFA, success and error paths.",
    spec: {
      title: "Login flow",
      direction: "TB",
      nodes: [
        { id: "start", label: "Open app", shape: "pill", variant: "muted" },
        { id: "creds", label: "Enter credentials" },
        { id: "valid", label: "Valid?", shape: "diamond", variant: "highlight" },
        { id: "mfa", label: "MFA challenge", icon: "lucide:smartphone" },
        { id: "ok", label: "Signed in", shape: "pill", variant: "success" },
        { id: "err", label: "Show error", variant: "danger" },
      ],
      edges: [
        { from: "start", to: "creds" },
        { from: "creds", to: "valid" },
        { from: "valid", to: "mfa", label: "yes" },
        { from: "valid", to: "err", label: "no" },
        { from: "mfa", to: "ok" },
        { from: "err", to: "creds", style: "dashed" },
      ],
    },
  },
  {
    id: "org-chart",
    name: "Team org chart",
    category: "Organization",
    description: "Lead, managers and teams with roles and skills.",
    spec: {
      title: "Team",
      direction: "TB",
      nodes: [
        { id: "lead", label: "Head of Engineering", sublabel: "Lead", icon: "lucide:crown", variant: "primary" },
        { id: "pm", label: "Product Manager", sublabel: "Roadmap", icon: "lucide:clipboard-list" },
        { id: "be", label: "Backend team", sublabel: "4 engineers", detail: "APIs · Data · Infra", icon: "lucide:server" },
        { id: "fe", label: "Frontend team", sublabel: "3 engineers", detail: "Web · Mobile · Design system", icon: "lucide:monitor" },
        { id: "qa", label: "QA", sublabel: "2 engineers", detail: "Automation · Release", icon: "lucide:bug" },
      ],
      edges: [
        { from: "lead", to: "pm", arrow: "none" },
        { from: "lead", to: "be", arrow: "none" },
        { from: "lead", to: "fe", arrow: "none" },
        { from: "lead", to: "qa", arrow: "none" },
      ],
    },
  },
  {
    id: "threat-model",
    name: "Threat model",
    category: "Security",
    description: "Trust boundaries, assets and attack paths for a quick STRIDE review.",
    spec: {
      title: "Threat model",
      direction: "LR",
      groups: [
        { id: "internet", label: "Internet", variant: "muted" },
        { id: "dmz", label: "DMZ" },
        { id: "internal", label: "Internal network" },
      ],
      nodes: [
        { id: "attacker", label: "Attacker", icon: "lucide:skull", variant: "danger", group: "internet" },
        { id: "user", label: "User", icon: "lucide:user", group: "internet" },
        { id: "web", label: "Web server", icon: "lucide:globe", group: "dmz" },
        { id: "api", label: "API", icon: "lucide:network", variant: "primary", group: "internal" },
        { id: "db", label: "Customer data", sublabel: "Asset", icon: "lucide:lock", variant: "highlight", group: "internal" },
      ],
      edges: [
        { from: "user", to: "web", label: "HTTPS" },
        { from: "attacker", to: "web", label: "injection", style: "dashed" },
        { from: "web", to: "api" },
        { from: "api", to: "db" },
      ],
    },
  },
  {
    id: "incident-response",
    name: "Incident response",
    category: "Security",
    description: "Detect, triage, contain, recover and learn.",
    spec: {
      title: "Incident response",
      direction: "LR",
      nodes: [
        { id: "detect", label: "Detect", sublabel: "Alert", icon: "lucide:bell-ring", variant: "highlight" },
        { id: "triage", label: "Triage", sublabel: "Severity", icon: "lucide:stethoscope" },
        { id: "contain", label: "Contain", icon: "lucide:shield-alert", variant: "danger" },
        { id: "recover", label: "Recover", icon: "lucide:refresh-cw" },
        { id: "review", label: "Postmortem", icon: "lucide:notebook-pen", variant: "success" },
      ],
      edges: [
        { from: "detect", to: "triage" },
        { from: "triage", to: "contain" },
        { from: "contain", to: "recover" },
        { from: "recover", to: "review" },
      ],
    },
  },
  {
    id: "c4-context",
    name: "System context (C4)",
    category: "Product",
    description: "Your system, its users and the external systems it talks to.",
    spec: {
      title: "System context",
      direction: "TB",
      nodes: [
        { id: "customer", label: "Customer", sublabel: "Person", icon: "lucide:user", variant: "muted" },
        { id: "admin", label: "Admin", sublabel: "Person", icon: "lucide:user-cog", variant: "muted" },
        { id: "system", label: "Our system", sublabel: "Software system", icon: "lucide:box", variant: "primary" },
        { id: "email", label: "Email provider", sublabel: "External", icon: "lucide:mail", variant: "muted" },
        { id: "payments", label: "Payments", sublabel: "External", icon: "lucide:credit-card", variant: "muted" },
      ],
      edges: [
        { from: "customer", to: "system", label: "uses" },
        { from: "admin", to: "system", label: "manages" },
        { from: "system", to: "email", label: "sends" },
        { from: "system", to: "payments", label: "charges" },
      ],
    },
  },
];

export function getTemplate(id: string) {
  return TEMPLATES.find((t) => t.id === id);
}
