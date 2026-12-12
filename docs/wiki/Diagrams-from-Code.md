# Diagrams from code

DrawMind can read your project's infrastructure and package files and draw the architecture for you. Parsing happens locally in your browser (or on your DrawMind server for agents); nothing is sent anywhere else.

## Supported files

| Source | Files | What becomes what |
|---|---|---|
| **Docker Compose** | `docker-compose.yml`, `compose.yaml`, `docker-compose.override.yml`… | Each **service** is a card (image, published ports, replicas) with a technology icon. `depends_on` and `links` become arrows; service names found in the environment (`DATABASE_URL=postgres://db:5432`) become dashed *env* arrows. Named **volumes** are drawn and linked. With several **networks**, services are grouped by network. Published ports get a **Clients** entry point. |
| **Terraform** | Every `*.tf` file of a configuration | **Resources**, **data sources** (muted) and **modules** are cards with provider icons (AWS, Google Cloud, Azure, Kubernetes…). A reference such as `aws_db_instance.db.address` becomes an arrow from the resource that uses it. Resources in a **VPC** (directly or through a subnet or security group) are grouped in it. Wiring resources (attachments, associations, policies, rules…) are hidden, but references through them are kept. |
| **npm** | One or more `package.json` (a monorepo's workspaces) | Each **package** is a card (web app, server, library or CLI, version, dependency count). Dependencies between workspace packages become arrows. **Notable libraries and services** (React, Fastify, Prisma, PostgreSQL, Redis, Claude API, MCP, AWS SDK…) are drawn as icons in a *Libraries & services* group. |

The result is an ordinary styled diagram: edit it, restyle it, arrange it, version it.

## How to use it

In **Templates & layout → From code**:

- **Project folder…** scans a whole folder (it skips `node_modules`, `.git`, `.terraform`, `dist` and `build`) and lists what it found, for example *Docker Compose · 5 services, 2 volumes*, *Terraform · 12 resources, 1 module* and *npm packages · 3 packages, 6 libraries*.
- **Files…** reads the files you pick.
- **Paste** the content of a file into the text box and click **Read pasted text**.

Then click **Insert** (next to your drawing) or **Replace** (clears the canvas first). The selected style is used.

Shortcut: opening or dropping these files with `Ctrl+O` or in the file browser creates a new diagram directly, one per kind.

## Tips

- Large configurations: when a Terraform configuration has more than ~24 resources, subnets, security groups and data sources are left out to keep it readable. Import one module folder at a time for detail.
- After importing, use `Alt+Shift+R` with another direction if the default top-to-bottom layout is too tall.
- Highlight what matters with variants: `Alt+2` for the entry point, `Alt+6` for something exposed.
- Agents can do this with the `diagram_from_code` tool: ask *"Read docker-compose.yml and draw it in DrawMind"*.

## Limits

- Parsing is best-effort: Terraform expressions are not evaluated (`count`, `for_each` and variables are not expanded), and Compose `extends` and profiles are ignored.
- Kubernetes manifests, Helm charts and other package managers are not supported yet.
