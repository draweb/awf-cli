/**
 * Plantilla base de artefactos AWF que `awf init` intenta instalar desde el registry.
 * Los paquetes deben existir en el registry (publicación desde `packages/registry-artifacts/`).
 */

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import type { CliRuntime } from "../runtime.js";
import type { Logger } from "./logger.js";
import { installWorkflow } from "./install-artifact.js";

/** Bump cuando cambie el conjunto base o reglas de upgrade. */
export const CURRENT_INIT_TEMPLATE_VERSION = 2;

/** Artefactos tipo skill */
export const BASE_SKILL_PACKAGES: readonly string[] = [
  "@awf/skill-cli-registry",
  "@awf/skill-contract",
  "@awf/skill-install-flow",
  "@awf/skill-error-codes",
  "@awf/skill-workspace-match",
  "@awf/skill-publish-flow",
  "@awf/skill-manifest",
  "@awf/skill-pat-lifecycle",
  "@awf/skill-cli-doctor",
];

/** Artefactos tipo cursor-rule */
export const BASE_RULE_PACKAGES: readonly string[] = [
  "@awf/rule-secrets-policy",
  "@awf/rule-post-code-tests",
  "@awf/rule-plan-tests",
  "@awf/rule-typescript-strict",
  "@awf/rule-pr-conventions",
  "@awf/rule-generate-tests-on-edit",
  "@awf/rule-validate-implementation",
];

export const IDE_TARGETS = {
  cursor:        { title: "Cursor (.cursor/)",      rulesDir: ".cursor/rules",   skillsDir: ".cursor/skills" },
  antigravity:   { title: "Antigravity (.agent/)",   rulesDir: ".agent/rules",    skillsDir: ".agents/skills" },
  "claude-code": { title: "Claude Code (.claude/)",  rulesDir: ".claude/rules",   skillsDir: ".claude/skills" },
  "gemini-cli":  { title: "Gemini CLI (.gemini/)",   rulesDir: ".gemini/rules",   skillsDir: ".gemini/skills" },
  windsurf:      { title: "Windsurf (.windsurf/)",   rulesDir: ".windsurf/rules", skillsDir: ".windsurf/rules" },
} as const;

export type IdeTargetKey = keyof typeof IDE_TARGETS;

export const defaultIdeChoices = Object.entries(IDE_TARGETS).map(([value, { title }]) => ({
  title,
  value,
}));

export function parseIdeCsv(s: string | undefined): string[] {
  if (!s?.trim()) return ["cursor"];
  const known = new Set(Object.keys(IDE_TARGETS));
  const parsed = [
    ...new Set(
      s
        .split(/[,;]+/)
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const valid: string[] = [];
  for (const ide of parsed) {
    if (known.has(ide)) {
      valid.push(ide);
    }
  }
  return valid.length ? valid : ["cursor"];
}

/**
 * Remapea una ruta de destino `.cursor/...` al directorio equivalente del IDE indicado.
 * Para IDEs distintos a cursor, renombra `.mdc` -> `.md`.
 */
export function remapInstallPath(originalTo: string, targetIde: IdeTargetKey): string {
  if (targetIde === "cursor") return originalTo;

  const target = IDE_TARGETS[targetIde];
  let mapped = originalTo;

  if (originalTo.startsWith(".cursor/skills/")) {
    mapped = originalTo.replace(/^\.cursor\/skills\//, `${target.skillsDir}/`);
  } else if (originalTo.startsWith(".cursor/rules/")) {
    mapped = originalTo.replace(/^\.cursor\/rules\//, `${target.rulesDir}/`);
  }

  if (mapped.endsWith(".mdc")) {
    mapped = mapped.slice(0, -4) + ".md";
  }

  return mapped;
}

export async function installBaseBundles(
  rt: CliRuntime,
  log: Logger,
  workspaceRoot: string,
  registry: string,
  opts: { dryRun: boolean; yes: boolean; json: boolean; ideTargets?: string[] },
): Promise<{ ok: string[]; skipped: { name: string; reason: string }[] }> {
  const ok: string[] = [];
  const skipped: { name: string; reason: string }[] = [];
  const all = [...BASE_SKILL_PACKAGES, ...BASE_RULE_PACKAGES];
  const spec = { mode: "latest" as const };
  const ides = opts.ideTargets?.length ? opts.ideTargets : ["cursor"];

  for (const name of all) {
    try {
      await installWorkflow(rt, log, opts, workspaceRoot, registry, name, spec);
      ok.push(name);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      skipped.push({ name, reason: msg });
      if (!opts.json) {
        log.warn(`Omitido ${name}: ${msg}`);
      }
    }
  }

  replicateToExtraIdes(workspaceRoot, ides, log, opts.json, opts.dryRun);

  return { ok, skipped };
}

/**
 * Crea las carpetas base y archivos de contexto para cada IDE seleccionado.
 */
export function ensureIdeDirectories(
  root: string,
  ideTargets: string[],
  projectName?: string,
): void {
  const label = projectName ?? "AWF project";
  for (const ide of ideTargets) {
    if (!(ide in IDE_TARGETS)) continue;
    const cfg = IDE_TARGETS[ide as IdeTargetKey];

    mkdirSync(join(root, cfg.rulesDir), { recursive: true });
    if (cfg.skillsDir !== cfg.rulesDir) {
      mkdirSync(join(root, cfg.skillsDir), { recursive: true });
    }
  }

  const ideSet = new Set(ideTargets);

  if (ideSet.has("antigravity")) {
    const agentsPath = join(root, "AGENTS.md");
    if (!existsSync(agentsPath)) {
      writeFileSync(agentsPath, `# ${label}\n\nWorkspace inicializado con AWF.\n`, "utf8");
    }
  }

  if (ideSet.has("gemini-cli")) {
    const geminiPath = join(root, "GEMINI.md");
    if (!existsSync(geminiPath)) {
      writeFileSync(geminiPath, `# ${label}\n\nWorkspace inicializado con AWF.\n`, "utf8");
    }
  }

  if (ideSet.has("claude-code")) {
    const claudeDir = join(root, ".claude");
    mkdirSync(claudeDir, { recursive: true });
    const claudePath = join(claudeDir, "CLAUDE.md");
    if (!existsSync(claudePath)) {
      writeFileSync(claudePath, `# ${label}\n\nWorkspace inicializado con AWF.\n`, "utf8");
    }
  }
}

/**
 * Copia archivos ya instalados bajo `.cursor/` a los directorios equivalentes
 * de cada IDE extra seleccionado.
 */
function replicateToExtraIdes(
  workspaceRoot: string,
  ides: string[],
  log: { info(m: string): void },
  json: boolean,
  dryRun: boolean,
): void {
  const extraIdes = ides.filter(
    (id): id is IdeTargetKey => id !== "cursor" && id in IDE_TARGETS,
  );
  if (!extraIdes.length) return;

  const cursorSkills = join(workspaceRoot, ".cursor", "skills");
  const cursorRules = join(workspaceRoot, ".cursor", "rules");

  for (const ide of extraIdes) {
    const target = IDE_TARGETS[ide];
    const pairs: Array<{ src: string; dest: string }> = [];

    if (existsSync(cursorSkills)) {
      collectCopyPairs(cursorSkills, ".cursor/skills", target.skillsDir, workspaceRoot, ide, pairs);
    }
    if (existsSync(cursorRules)) {
      collectCopyPairs(cursorRules, ".cursor/rules", target.rulesDir, workspaceRoot, ide, pairs);
    }

    if (!pairs.length) continue;
    if (!json) log.info(`Replicando ${pairs.length} archivo(s) a ${ide}`);
    if (dryRun) continue;

    for (const { src, dest } of pairs) {
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(src, dest);
    }
  }
}

function collectCopyPairs(
  srcDir: string,
  srcPrefix: string,
  destPrefix: string,
  workspaceRoot: string,
  ide: IdeTargetKey,
  out: Array<{ src: string; dest: string }>,
): void {
  const entries = readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const relPath = `${srcPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      collectCopyPairs(srcPath, relPath, destPrefix, workspaceRoot, ide, out);
    } else {
      const remapped = remapInstallPath(relPath, ide);
      const destPath = join(workspaceRoot, ...remapped.split(/[/\\]/).filter(Boolean));
      out.push({ src: srcPath, dest: destPath });
    }
  }
}
