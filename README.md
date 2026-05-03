# `awf` — CLI Agent Workspace Factory

## Instalación (desarrollo en monorepo)

```bash
pnpm install
pnpm --filter awf build
pnpm exec --filter awf node dist/cli.js --help
```

Publicación global típica: `npm i -g awf` (cuando el paquete esté publicado en npm).

## Variables de entorno

| Variable | Descripción |
|----------|-------------|
| `AWF_REGISTRY_URL` | URL base del registry (prioridad sobre `awf.workspace.json` y `~/.awf/config.json`) |
| `AWF_TOKEN` | PAT (alternativa al archivo `~/.awf/token`) |
| `AWF_YES` | Si vale `1`, equivale a `--yes` en comandos interactivos |
| `AWF_PROJECT_NAME` | Con `awf init --json`, nombre del proyecto |
| `DEBUG` | Incluir `awf` para trazas `debug` |

## Seguridad `postinstall`

Los manifests pueden declarar `scripts.postinstall`. El CLI **no** ejecuta scripts salvo `--run-scripts` (uso explícito; revisar el manifest antes).

## Ecosistema local (smoke)

1. `docker compose -f infra/docker-compose.yml up -d` (Postgres + Redis).
2. Copiar `apps/web/.env.example` → `apps/web/.env.local` y ajustar si hace falta.
3. `pnpm --filter web exec prisma migrate deploy`
4. `pnpm run verify` (build paquetes + CLI + tests sin levantar Next).
5. `pnpm run verify:full` requiere DB migrada y variables para `next build` (p. ej. `DATABASE_URL`, `SESSION_SECRET`).
6. `pnpm --filter web dev` y `AWF_REGISTRY_URL=http://localhost:3000 awf doctor --online` (sin workspace solo chequea `/health`).

## Referencias

- Producto: `docs/requeriments.md`
- Plan CLI: `docs/plan-desarrollo-cli-awf.md`
- Matriz QA interna: `TRACEABILITY.md`
- CI: `.github/workflows/ci.yml`
