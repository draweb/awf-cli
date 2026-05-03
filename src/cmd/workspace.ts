import type { Command } from "commander";
import type { WorkspaceListItem } from "@awf/api-contract";
import type { CliRuntime } from "../runtime.js";
import {
  apiListWorkspaces,
  apiGetWorkspace,
  apiCreateWorkspace,
  apiPatchWorkspace,
  apiFetchWorkspaceSnapshot,
  apiMatchWorkspaces,
} from "../lib/api-service.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace, writeWorkspace } from "../lib/workspace.js";
import { formatTable } from "../lib/text-table.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { resolveWorkspaceRef } from "../lib/workspace-ref.js";
import { installArtifactsFromSnapshot } from "../lib/workspace-snapshot-install.js";
import { detectProjectStacks } from "../lib/detect-project-stack.js";
import type { CreateWorkspaceRequestBody, UpdateWorkspaceRequestBody } from "@awf/api-contract";

const MAX_PAGES = 100;
const DESC_TRUNC = 48;
const STACKS_TRUNC = 64;

function trunc(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 1))}…`;
}

function clampLimit(n: number): number {
  if (!Number.isFinite(n) || n < 1) return 50;
  return Math.min(100, Math.floor(n));
}

/** Query de lista: el CLI solo lista workspaces en estado `active` (no draft/archived). */
export function buildWorkspaceListQuery(opts: { limit: number; q?: string | undefined }) {
  return {
    limit: opts.limit,
    status: "active" as const,
    ...(opts.q ? { q: opts.q } : {}),
  };
}

async function fetchAllWorkspaces(
  rt: CliRuntime,
  registry: string,
  opts: { limit: number; q?: string },
): Promise<WorkspaceListItem[]> {
  const out: WorkspaceListItem[] = [];
  let cursor: string | null | undefined = undefined;
  for (let remaining = MAX_PAGES; remaining > 0; remaining -= 1) {
    const res = await apiListWorkspaces(rt, registry, {
      ...buildWorkspaceListQuery(opts),
      cursor: cursor ?? undefined,
    });
    out.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return out;
}

function rowForItem(it: WorkspaceListItem, full: boolean): string[] {
  const stacks = it.stacks.join(", ");
  const desc = full ? it.description : trunc(it.description, DESC_TRUNC);
  return [
    it.slug,
    it.name,
    it.semver,
    it.status,
    String(it.artifactCount),
    full ? stacks : trunc(stacks, STACKS_TRUNC),
    it.updatedAt.length >= 19 ? it.updatedAt.slice(0, 19) : it.updatedAt,
    it.ownerId,
    it.id,
    desc,
  ];
}

export function registerWorkspace(program: Command): void {
  const ws = program.command("workspace").description("Workspaces del registry (requiere login / PAT)");

  ws.command("list")
    .description(
      "Lista workspaces activos visibles para tu usuario (solo estado active; tabla o --json)",
    )
    .option("--limit <n>", "Tamaño de página (1–100, default 50)", "50")
    .option("--q <texto>", "Buscar por nombre o slug (contiene)")
    .option("--full", "Sin truncar descripción ni stacks en la tabla")
    .action(async (opts: { limit?: string; q?: string; full?: boolean }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      const wfile = root ? readWorkspace(root) : null;
      const registry = resolveRegistryUrl(wfile);
      const json = rootOpts(cmd).json;

      const limit = clampLimit(Number(opts.limit ?? 50));

      const items = await fetchAllWorkspaces(rt, registry, {
        limit,
        q: opts.q?.trim() || undefined,
      });

      if (json) {
        log.jsonPayload(true, {
          registry,
          status: "active",
          items,
          count: items.length,
        });
        return;
      }

      if (!items.length) {
        log.info("No hay workspaces para mostrar.");
        return;
      }

      const full = !!opts.full;
      const headers = [
        "slug",
        "name",
        "semver",
        "status",
        "artifacts",
        "stacks",
        "updatedAt",
        "ownerId",
        "id",
        "description",
      ];
      const rows = items.map((it) => rowForItem(it, full));
      log.info(formatTable(headers, rows));
      log.info(`(${items.length} workspace${items.length === 1 ? "" : "s"})`);
    });

  ws.command("show")
    .description("Detalle de un workspace (ID o slug)")
    .argument("<ref>", "UUID del workspace o slug")
    .action(async (ref: string, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      const wfile = root ? readWorkspace(root) : null;
      const registry = resolveRegistryUrl(wfile);
      const { id } = await resolveWorkspaceRef(rt, registry, ref);
      const d = await apiGetWorkspace(rt, registry, id);
      if (rootOpts(cmd).json) {
        log.jsonPayload(true, { registry, workspace: d.workspace });
        return;
      }
      log.info(JSON.stringify(d.workspace, null, 2));
    });

  ws.command("create")
    .description("Crear workspace en el registry")
    .requiredOption("--name <text>", "Nombre visible")
    .option("--slug <text>", "Slug único")
    .option("--description <text>", "Descripción")
    .option("--status <s>", "draft | active | archived", "draft")
    .action(async (opts: { name: string; slug?: string; description?: string; status?: string }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      const wfile = root ? readWorkspace(root) : null;
      const registry = resolveRegistryUrl(wfile);
      const body: CreateWorkspaceRequestBody = {
        name: opts.name,
        slug: opts.slug,
        description: opts.description ?? "",
        stacks: [],
        status: (opts.status as "draft" | "active" | "archived") ?? "draft",
      };
      const res = await apiCreateWorkspace(rt, registry, body);
      if (rootOpts(cmd).json) {
        log.jsonPayload(true, { registry, workspace: res.workspace });
        return;
      }
      log.info(`Workspace creado: ${res.workspace.slug} (${res.workspace.id})`);
    });

  ws.command("update")
    .description("Actualizar workspace (solo owner / admin según API)")
    .argument("<ref>", "ID o slug")
    .option("--name <text>", "Nombre")
    .option("--description <text>", "Descripción")
    .option("--status <s>", "draft | active | archived")
    .option("--semver <v>", "Versión SemVer del workspace catálogo")
    .action(
      async (
        ref: string,
        opts: { name?: string; description?: string; status?: string; semver?: string },
        cmd: Command,
      ) => {
        const rt = runtimeFrom(cmd);
        const log = createLogger(rt);
        const root = findWorkspaceRoot(process.cwd());
        const wfile = root ? readWorkspace(root) : null;
        const registry = resolveRegistryUrl(wfile);
        const { id } = await resolveWorkspaceRef(rt, registry, ref);
        const body: UpdateWorkspaceRequestBody = {};
        if (opts.name !== undefined) body.name = opts.name;
        if (opts.description !== undefined) body.description = opts.description;
        if (opts.status !== undefined) body.status = opts.status as "draft" | "active" | "archived";
        if (opts.semver !== undefined) body.semver = opts.semver;
        const res = await apiPatchWorkspace(rt, registry, id, body);
        if (rootOpts(cmd).json) {
          log.jsonPayload(true, { registry, workspace: res.workspace });
          return;
        }
        log.info(`Workspace actualizado: ${res.workspace.slug}`);
      },
    );

  ws.command("use")
    .description("Vincula el proyecto local a un workspace del registry e instala sus artefactos")
    .argument("<ref>", "ID o slug del workspace")
    .option("--dry-run", "Mostrar plan sin escribir")
    .option("-y, --yes", "Sin prompts")
    .option("--no-install", "Solo guardar linkedRegistryWorkspaceId, sin instalar artefactos")
    .action(
      async (
        ref: string,
        opts: { dryRun?: boolean; yes?: boolean; noInstall?: boolean },
        cmd: Command,
      ) => {
        const rt = runtimeFrom(cmd);
        const log = createLogger(rt);
        const root = findWorkspaceRoot(process.cwd());
        if (!root) throw new Error("No hay awf.workspace.json; ejecutá awf init.");
        const ws = readWorkspace(root);
        const registry = resolveRegistryUrl(ws);
        const { id } = await resolveWorkspaceRef(rt, registry, ref);
        const snapshot = await apiFetchWorkspaceSnapshot(rt, registry, id);
        const next = {
          ...ws,
          linkedRegistryWorkspaceId: id,
          stack: [...new Set([...(ws.stack ?? []), ...snapshot.stacks])],
        };
        writeWorkspace(root, next);

        let installResults: unknown[] = [];
        if (!opts.noInstall) {
          const yes = !!opts.yes || process.env.AWF_YES === "1";
          installResults = await installArtifactsFromSnapshot(
            rt,
            log,
            { dryRun: !!opts.dryRun, yes, json: rootOpts(cmd).json },
            root,
            registry,
            snapshot,
          );
        }
        if (rootOpts(cmd).json) {
          log.jsonPayload(true, {
            registry,
            linkedRegistryWorkspaceId: id,
            workspace: next,
            snapshot,
            installResults,
          });
          return;
        }
        log.info(`Proyecto vinculado al workspace ${id}.`);
      },
    );

  ws.command("sync")
    .description("Re-descarga el snapshot del workspace vinculado y reinstala artefactos")
    .option("--dry-run", "Sin escribir")
    .option("-y, --yes", "Sin prompts")
    .action(async (opts: { dryRun?: boolean; yes?: boolean }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      if (!root) throw new Error("No hay awf.workspace.json.");
      const ws = readWorkspace(root);
      const id = ws.linkedRegistryWorkspaceId;
      if (!id) throw new Error("No hay linkedRegistryWorkspaceId; ejecutá awf workspace use <ref>.");
      const registry = resolveRegistryUrl(ws);
      const snapshot = await apiFetchWorkspaceSnapshot(rt, registry, id);
      const yes = !!opts.yes || process.env.AWF_YES === "1";
      const installResults = await installArtifactsFromSnapshot(
        rt,
        log,
        { dryRun: !!opts.dryRun, yes, json: rootOpts(cmd).json },
        root,
        registry,
        snapshot,
      );
      if (rootOpts(cmd).json) {
        log.jsonPayload(true, { registry, snapshot, installResults });
        return;
      }
      log.info("Sincronización completada.");
    });

  ws.command("match")
    .description("Ranking de workspaces del registry según stacks (POST /workspaces/match)")
    .option("--stack <csv>", "Stacks a comparar (coma). Por defecto: detección local + stack del awf.workspace.json")
    .option("--limit <n>", "Máximo de resultados (1–50)", "20")
    .action(async (opts: { stack?: string; limit?: string }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      const wfile = root ? readWorkspace(root) : null;
      const registry = resolveRegistryUrl(wfile);
      let stacks: string[] = [];
      if (opts.stack?.trim()) {
        stacks = opts.stack.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
      } else if (root && wfile) {
        stacks = [...new Set([...(wfile.stack ?? []), ...detectProjectStacks(root)])];
      } else {
        stacks = detectProjectStacks(process.cwd());
      }
      const limit = Math.min(50, Math.max(1, Number(opts.limit ?? 20) || 20));
      const res = await apiMatchWorkspaces(rt, registry, { stacks, limit });
      if (rootOpts(cmd).json) {
        log.jsonPayload(true, { registry, query: { stacks, limit }, ...res });
        return;
      }
      if (!res.items.length) {
        log.info("Sin resultados.");
        return;
      }
      const headers = ["score", "slug", "name", "workspaceId", "reasons"];
      const rows = res.items.map((it) => [
        String(it.score),
        it.slug,
        it.name,
        it.workspaceId,
        it.reasons.join("; "),
      ]);
      log.info(formatTable(headers, rows));
    });
}
