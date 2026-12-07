#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Kazuni } from "./client";
import { DEFAULT_BASE_URL, request } from "./request";
import type { AutomationDefinition, AutomationStatus } from "./resources/automations";

interface CliConfig {
  apiKey?: string;
  baseUrl?: string;
}

function configPath(): string {
  return join(homedir(), ".config", "kazuni", "config.json");
}

function loadConfig(): CliConfig {
  try {
    return JSON.parse(readFileSync(configPath(), "utf8")) as CliConfig;
  } catch {
    return {};
  }
}

function saveConfig(cfg: CliConfig): void {
  const path = configPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function parseFlags(args: string[]): {
  positional: string[];
  flags: Record<string, string | boolean>;
} {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === undefined) continue;
    if (token === "--json") {
      flags.json = true;
    } else if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith("-")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else if (token === "-f" && args[i + 1]) {
      const next = args[i + 1];
      if (next) {
        flags.f = next;
      }
      i++;
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function resolveClient(flags: Record<string, string | boolean>): {
  client: Kazuni;
  apiKey: string;
  baseUrl: string;
} {
  const cfg = loadConfig();
  const apiKey =
    (typeof flags["api-key"] === "string" ? flags["api-key"] : undefined) ??
    process.env.KAZUNI_API_KEY ??
    cfg.apiKey;
  const baseUrl =
    (typeof flags["base-url"] === "string" ? flags["base-url"] : undefined) ??
    process.env.KAZUNI_BASE_URL ??
    cfg.baseUrl ??
    DEFAULT_BASE_URL;

  if (!apiKey) {
    throw new Error("Missing API key. Set KAZUNI_API_KEY or run: kazuni login --key <cl_...>");
  }

  return {
    client: new Kazuni({ apiKey, baseUrl }),
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/, ""),
  };
}

function output(data: unknown, asJson: boolean, humanFormatter?: () => string): void {
  if (asJson || !humanFormatter) {
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log(humanFormatter());
  }
}

export async function runCli(argv: string[]): Promise<number> {
  const { positional, flags } = parseFlags(argv);
  const asJson = Boolean(flags.json);
  const [group, cmd, arg1] = positional;

  if (!group || group === "help" || flags.help) {
    console.log(
      [
        "Usage: kazuni <command> [options]",
        "",
        "Commands:",
        "  login --key <cl_...> [--base-url <url>]",
        "  automations list [--status <status>] [--json]",
        "  automations get <slug> [--json]",
        "  automations apply -f <path.json> [--json]",
        "  automations dry-run <slug> [--json]",
        "  automations activate <slug> [--json]",
        "  automations pause <slug> [--json]",
        "  automations test <slug> --step <key> --email <addr> [--external-id <id>] [--json]",
        "  automations stats <slug> [--json]",
        "  events send --name <event> --email <addr> [--external-id <id>] [--data '<json>'] [--json]",
        "  templates list [--json]",
        "  templates push -f <path.html> --name <name> [--subject <subj>] [--json]",
      ].join("\n"),
    );
    return 0;
  }

  if (group === "login") {
    const key = typeof flags.key === "string" ? flags.key : undefined;
    if (!key) throw new Error("kazuni login requires --key <cl_...>");
    const baseUrl = typeof flags["base-url"] === "string" ? flags["base-url"] : DEFAULT_BASE_URL;
    saveConfig({ apiKey: key, baseUrl });
    output(
      { saved: true, path: configPath(), baseUrl },
      asJson,
      () => `Saved credentials to ${configPath()}`,
    );
    return 0;
  }

  const { client, apiKey, baseUrl } = resolveClient(flags);

  if (group === "automations") {
    if (cmd === "list") {
      const status =
        typeof flags.status === "string" ? (flags.status as AutomationStatus) : undefined;
      const res = await client.automations.list(status ? { status } : undefined);
      output(res, asJson, () =>
        res.automations.length === 0
          ? "No automations found."
          : res.automations
              .map((a) => `${a.slug}\t${a.status}\tv${a.version}\t${a.name}`)
              .join("\n"),
      );
      return 0;
    }

    if (cmd === "get") {
      if (!arg1) throw new Error("Usage: kazuni automations get <slug>");
      const res = await client.automations.get(arg1);
      output(res, asJson);
      return 0;
    }

    if (cmd === "apply") {
      const file = typeof flags.f === "string" ? flags.f : undefined;
      if (!file) throw new Error("Usage: kazuni automations apply -f <path.json>");
      const raw = JSON.parse(readFileSync(file, "utf8")) as AutomationDefinition;
      const slug = raw.slug ?? arg1;
      if (!slug) throw new Error("Automation JSON must include slug");
      const res = await client.automations.upsert(slug, raw);
      output(res, asJson, () => `Applied ${res.slug} (v${res.version}, status: ${res.status})`);
      return 0;
    }

    if (cmd === "dry-run") {
      if (!arg1) throw new Error("Usage: kazuni automations dry-run <slug>");
      const res = await client.automations.dryRun(arg1);
      output(res, asJson, () =>
        [
          `Dry run for ${res.slug} (${res.status})`,
          `  matching_trigger: ${res.matching_trigger}`,
          `  would_enroll_today: ${res.would_enroll_today}`,
          `  holdout_count: ${res.holdout_count}`,
          `  excluded_suppressed: ${res.excluded_suppressed}`,
          `  excluded_frequency_cap: ${res.excluded_frequency_cap}`,
          `  excluded_cooldown: ${res.excluded_cooldown}`,
        ].join("\n"),
      );
      return 0;
    }

    if (cmd === "activate") {
      if (!arg1) throw new Error("Usage: kazuni automations activate <slug>");
      const res = await client.automations.activate(arg1);
      output(res, asJson, () => `Activated ${res.slug} (v${res.version})`);
      return 0;
    }

    if (cmd === "pause") {
      if (!arg1) throw new Error("Usage: kazuni automations pause <slug>");
      const res = await client.automations.pause(arg1);
      output(res, asJson, () => `Paused ${res.slug} (v${res.version})`);
      return 0;
    }

    if (cmd === "test") {
      if (!arg1)
        throw new Error("Usage: kazuni automations test <slug> --step <key> --email <addr>");
      const stepKey = typeof flags.step === "string" ? flags.step : undefined;
      const email = typeof flags.email === "string" ? flags.email : undefined;
      if (!stepKey || !email) {
        throw new Error("kazuni automations test requires --step <key> and --email <addr>");
      }
      const externalId =
        typeof flags["external-id"] === "string" ? flags["external-id"] : undefined;
      const res = await client.automations.test(arg1, {
        step_key: stepKey,
        email,
        ...(externalId ? { external_id: externalId } : {}),
      });
      output(
        res,
        asJson,
        () =>
          `Test ${res.slug}/${res.step_key}: ${res.status}${res.message_id ? ` (${res.message_id})` : ""}`,
      );
      return 0;
    }

    if (cmd === "stats") {
      if (!arg1) throw new Error("Usage: kazuni automations stats <slug>");
      const res = await client.automations.stats(arg1);
      output(res, asJson, () =>
        [
          `Stats for ${res.slug} (${res.status}, v${res.version})`,
          `  enrollments: ${JSON.stringify(res.enrollments)}`,
          `  daily_cap: ${res.daily_cap.used_today} / ${res.daily_cap.limit ?? "unlimited"}`,
          `  treatment_return_rate: ${(res.treatment_return_rate * 100).toFixed(1)}%`,
        ].join("\n"),
      );
      return 0;
    }
  }

  if (group === "events" && cmd === "send") {
    const name = typeof flags.name === "string" ? flags.name : undefined;
    const email = typeof flags.email === "string" ? flags.email : undefined;
    const externalId = typeof flags["external-id"] === "string" ? flags["external-id"] : undefined;
    if (!name || (!email && !externalId)) {
      throw new Error("Usage: kazuni events send --name <event> --email <addr> [--data '<json>']");
    }
    const properties =
      typeof flags.data === "string" ? (JSON.parse(flags.data) as Record<string, unknown>) : {};
    const idempotencyKey =
      typeof flags["idempotency-key"] === "string" ? flags["idempotency-key"] : undefined;

    const res = await client.events.track({
      event_name: name,
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      contact: {
        ...(email ? { email } : {}),
        ...(externalId ? { external_id: externalId } : {}),
      },
      properties,
    });
    output(res, asJson, () => `Accepted ${res.accepted} event(s), duplicates: ${res.duplicates}`);
    return 0;
  }

  if (group === "templates") {
    const reqConfig = { apiKey, baseUrl, timeout: 15_000, maxRetries: 2 };
    if (cmd === "list") {
      const res = await request<unknown>(reqConfig, "GET", "/v1/templates");
      output(res, asJson);
      return 0;
    }
    if (cmd === "push") {
      const file = typeof flags.f === "string" ? flags.f : undefined;
      const name = typeof flags.name === "string" ? flags.name : undefined;
      if (!file || !name) {
        throw new Error(
          "Usage: kazuni templates push -f <path.html> --name <name> [--subject <subj>]",
        );
      }
      const rawHtml = readFileSync(file, "utf8");
      const subject = typeof flags.subject === "string" ? flags.subject : name;
      const res = await request<unknown>(reqConfig, "POST", "/v1/templates", {
        name,
        subject,
        kind: "raw_html",
        rawHtml,
      });
      output(res, asJson);
      return 0;
    }
  }

  throw new Error(`Unknown command: ${positional.join(" ")}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
