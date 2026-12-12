# Self-hosting

DrawMind is one container with no external services: SQLite and the git repositories live in a single volume.

## Run

```bash
docker compose up -d --build
```

The app, its API and the MCP endpoint are served on port `3210`.

## Configuration

Put these in a `.env` file next to `docker-compose.yml` or in the environment:

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Enables the built-in AI generator. Optional: MCP agents work without it. |
| `DRAWMIND_AI_MODEL` | Model for the generator, default `claude-opus-5-5`. |
| `DRAWMIND_AI_EFFORT` | `low` / `medium` / `high` / `xhigh` / `max`, default `medium`. |
| `DRAWMIND_TOKEN` | Protects the API and MCP with a bearer token. The web app asks for it once; agents send it as a bearer token. |
| `PUBLIC_URL` | Public URL of the instance, used in the links returned to agents. |
| `PORT` | Port to listen on (default `3210`). |

Set `DRAWMIND_TOKEN` whenever the instance is reachable by anyone but you.

## Data and backups

- Everything is in the `/data` volume: `drawmind.db` (SQLite) and `repos/<project>/` (git repositories).
- **Back up** by copying the volume while the container is stopped, or by pushing each project to a git remote.
- To edit a project's repository from the host, mount it: `./my-diagrams:/data/repos/<project-slug>`.

## Update

```bash
git pull
docker compose up -d --build
```

Data is kept; the database migrates itself on start.

## Optional: your own Forgejo

`docker compose --profile forgejo up -d` also starts a Forgejo git server, so you can push projects to a git host on the same machine.

## Reverse proxy

Behind Nginx, Traefik or Caddy, forward everything to port 3210 and keep streaming responses unbuffered (live updates use Server-Sent Events on `/api/diagrams/<id>/events`). Set `PUBLIC_URL` to the external address.
