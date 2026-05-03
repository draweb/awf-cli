# Trazabilidad CLI `awf` vs documentación

Referencia interna para QA y revisión de contrato (no sustituye `docs/requeriments.md`).

## Flujos (requeriments)

| Documento | Flujo | Comportamiento CLI |
|-----------|--------|-------------------|
| §12 Opción A | Publicación CLI | `login` → `asset validate` → `pack` → `publish --changelog` (multipart `POST …/versions`) |
| §13 | Instalación | `install`: resolve → descarga tarball API → checksum → extract → plan → apply → lock + workspace → `POST /install-events` |
| §14 | Workspace / lock | `awf.workspace.json`, `awf.lock.json` deterministas; lock atómico |
| §15 | Comandos | `init`, `search`, `install`, `outdated`, `update`, `remove`, `pack`, `publish`, `login`, `doctor`, `asset validate` |
| §16–§17 | Merge / Cursor | bloques `<!-- awf:begin id -->` en merge Markdown; JSON merge superficial si `.json` + `merge: true` |

## Modelo §10 (entidades servidor; CLI solo contrato HTTP)

| Entidad | Uso en CLI |
|---------|------------|
| Artifact / ArtifactVersion | Datos vía `resolve` y respuesta de `publish` |
| DistTag | `publish --tag`, `install @pkg@tag`, `resolve?tag=` |
| InstallEvent | Cuerpo `POST /install-events`: `artifactName`, `version`, `projectName?`, `workspacePathHash?`, `cliVersion` |
| AuditLog | Solo servidor |

## Comando → HTTP (plan CLI Apéndice B / apps/web)

| Comando | Rutas típicas |
|---------|-----------------|
| `login` / `whoami` | `GET /api/v1/auth/me` |
| `search` | `GET /api/v1/search?q=` |
| `install` | `GET …/resolve`, `GET …/tarball/:version`, `POST /api/v1/install-events` |
| `publish` | `POST …/artifacts/:name/versions` (multipart) |
| `asset validate` | validación local + `POST /api/v1/validate/manifest` |
| `doctor --online` | `GET /api/v1/health` |

## Integraciones

- `@awf/manifest-schema`: preflight `awf.asset.json`
- `@awf/api-contract`: URLs y tipos compartidos (`encodeURIComponent` del nombre de artefacto)
- Variables: `AWF_REGISTRY_URL`, `AWF_TOKEN`, `AWF_YES`

## Comprobaciones de ecosistema

| Comando / flujo | Qué valida |
|-----------------|------------|
| `pnpm run verify` | Build `manifest-schema`, `api-contract`, CLI + `test:all` |
| `pnpm run verify:full` | Además `next build` (requiere env + DB alineada a Prisma) |
| `docker compose -f infra/docker-compose.yml up -d` | Postgres/Redis locales |
| `awf doctor --online` | `GET /health` con `resolveRegistryUrl(null)` (sin `awf.workspace.json` sirve para smoke si hay `AWF_REGISTRY_URL` o `~/.awf/config.json`) |
| `.github/workflows/ci.yml` | CI en Ubuntu + Postgres servicio |
