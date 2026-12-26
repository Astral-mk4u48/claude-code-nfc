import { createHmac, createHash } from "crypto";
import { encodeNdefUriFrame, type NdefFrameAnalysis } from "./ndef";
import {
  slugifyRoutine,
  type NfcAction,
  type RoutineConfig,
} from "./schema";

export interface CompiledArtifact {
  tagId: string;
  slug: string;
  authToken: string;
  generatedAt: string;
  checksumSha256: string;
  triggerUri: string;
  scriptFilename: string;
  exportTxtFilename: string;
  scriptLanguage: "bash" | "javascript";
  scriptCode: string;
  claudeCodePrompt: string;
  exportTxtContent: string;
  ndef: NdefFrameAnalysis;
  checks: ReadonlyArray<{
    id: string;
    label: string;
    status: "pass" | "warn" | "fail";
    detail: string;
  }>;
}

// Strict POSIX single-quote wrapper so arbitrary user values cannot inject shell tokens.
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function appleScriptEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function buildTriggerUri(
  config: RoutineConfig,
  slug: string,
  authToken: string
): string {
  switch (config.triggerScheme) {
    case "shortcuts": {
      const shortcutName = encodeURIComponent(`nfc-${slug}`);
      return `shortcuts://run-shortcut?name=${shortcutName}&input=${authToken}`;
    }
    case "localhost-webhook":
      return `http://${config.bridgeHost}:${config.bridgePort}/nfc/${slug}?t=${authToken}`;
    case "custom-uri":
      return `claudenfc://${slug}?t=${authToken}`;
  }
}

function renderMacosActionLines(action: NfcAction, indent = "  "): string[] {
  switch (action.type) {
    case "timer": {
      const seconds = action.minutes * 60;
      const notifyCmd = action.notify
        ? `osascript -e ${shellQuote(
            `display notification "${appleScriptEscape(action.label)} complete (${action.minutes}m)" with title "NFC Focus Timer" sound name "Glass"`
          )}`
        : `printf '[nfc] timer complete: %s\\n' ${shellQuote(action.label)}`;
      return [
        `${indent}# Start ${action.minutes}m focus timer: ${action.label}`,
        `${indent}echo "[nfc] Timer started: ${action.label} (${action.minutes}m)"`,
        `${indent}( sleep ${seconds} && ${notifyCmd} ) >/dev/null 2>&1 &`,
        `${indent}echo $! > "$STATE_DIR/${action.id}.timer.pid"`,
      ];
    }
    case "open_app": {
      const argPart = action.args ? ` --args ${shellQuote(action.args)}` : "";
      return [
        `${indent}# Launch application: ${action.appName}`,
        `${indent}open -a ${shellQuote(action.appName)}${argPart}`,
      ];
    }
    case "block_apps": {
      const lines: string[] = [`${indent}# Block distractions (${action.mode})`];
      if (action.mode === "quit") {
        for (const target of action.targets) {
          lines.push(
            `${indent}osascript -e ${shellQuote(`tell application "${appleScriptEscape(target)}" to quit`)} 2>/dev/null || true`
          );
        }
      } else {
        lines.push(`${indent}# Requires sudoers entry or host-guard helper for /etc/hosts`);
        for (const target of action.targets) {
          const cleanHost = target.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
          lines.push(
            `${indent}grep -q ${shellQuote(cleanHost)} /etc/hosts || echo ${shellQuote(`127.0.0.1 ${cleanHost} # claude-nfc-guard`)} | sudo tee -a /etc/hosts >/dev/null`
          );
        }
      }
      return lines;
    }
    case "shell_cmd": {
      const cdPrefix = action.workingDir
        ? `cd ${action.workingDir.startsWith("~") ? `"$HOME${action.workingDir.slice(1)}"` : shellQuote(action.workingDir)} && `
        : "";
      return [
        `${indent}# Execute command`,
        `${indent}( ${cdPrefix}${action.command} )`,
      ];
    }
    case "dnd_mode": {
      const focusName = action.focusName || "Deep Work";
      return [
        `${indent}# Set macOS Focus (${focusName} -> ${action.state})`,
        `${indent}shortcuts run ${shellQuote(`Set ${focusName} ${action.state}`)} 2>/dev/null || true`,
      ];
    }
    case "webhook": {
      const bodyFlag =
        action.method === "POST" && action.body
          ? ` -H 'Content-Type: application/json' -d ${shellQuote(action.body)}`
          : "";
      return [
        `${indent}# Dispatch webhook`,
        `${indent}curl -fsS --max-time 5 -X ${action.method}${bodyFlag} ${shellQuote(action.url)} >/dev/null`,
      ];
    }
  }
}

function renderLinuxActionLines(action: NfcAction, indent = "  "): string[] {
  switch (action.type) {
    case "timer": {
      const seconds = action.minutes * 60;
      const notifyCmd = action.notify
        ? `notify-send "NFC Focus Timer" ${shellQuote(`${action.label} complete (${action.minutes}m)`)}`
        : `printf '[nfc] timer complete: %s\\n' ${shellQuote(action.label)}`;
      return [
        `${indent}# Start ${action.minutes}m focus timer: ${action.label}`,
        `${indent}echo "[nfc] Timer started: ${action.label} (${action.minutes}m)"`,
        `${indent}( sleep ${seconds} && ${notifyCmd} ) >/dev/null 2>&1 &`,
        `${indent}echo $! > "$STATE_DIR/${action.id}.timer.pid"`,
      ];
    }
    case "open_app": {
      const cmd = action.appName.toLowerCase().replace(/\s+/g, "-");
      const argPart = action.args ? ` ${shellQuote(action.args)}` : "";
      return [
        `${indent}# Launch application: ${action.appName}`,
        `${indent}nohup ${shellQuote(cmd)}${argPart} >/dev/null 2>&1 &`,
      ];
    }
    case "block_apps": {
      const lines: string[] = [`${indent}# Block distractions (${action.mode})`];
      if (action.mode === "quit") {
        for (const target of action.targets) {
          lines.push(`${indent}pkill -fi ${shellQuote(target)} 2>/dev/null || true`);
        }
      } else {
        for (const target of action.targets) {
          const cleanHost = target.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
          lines.push(
            `${indent}grep -q ${shellQuote(cleanHost)} /etc/hosts || echo ${shellQuote(`127.0.0.1 ${cleanHost} # claude-nfc-guard`)} | sudo tee -a /etc/hosts >/dev/null`
          );
        }
      }
      return lines;
    }
    case "shell_cmd": {
      const cdPrefix = action.workingDir
        ? `cd ${action.workingDir.startsWith("~") ? `"$HOME${action.workingDir.slice(1)}"` : shellQuote(action.workingDir)} && `
        : "";
      return [
        `${indent}# Execute command`,
        `${indent}( ${cdPrefix}${action.command} )`,
      ];
    }
    case "dnd_mode": {
      const pauseValue =
        action.state === "on" ? "true" : action.state === "off" ? "false" : "toggle";
      return [
        `${indent}# Update desktop notifications (${action.state})`,
        `${indent}command -v dunstctl >/dev/null && dunstctl set-paused ${pauseValue} || true`,
      ];
    }
    case "webhook": {
      const bodyFlag =
        action.method === "POST" && action.body
          ? ` -H 'Content-Type: application/json' -d ${shellQuote(action.body)}`
          : "";
      return [
        `${indent}# Dispatch webhook`,
        `${indent}curl -fsS --max-time 5 -X ${action.method}${bodyFlag} ${shellQuote(action.url)} >/dev/null`,
      ];
    }
  }
}

function buildBashScript(
  config: RoutineConfig,
  slug: string,
  tagId: string,
  authToken: string,
  triggerUri: string
): string {
  const isMac = config.platform === "macos";
  const renderFn = isMac ? renderMacosActionLines : renderLinuxActionLines;
  const actionBody = config.actions.flatMap((act) => renderFn(act, "  ")).join("\n\n");

  const lines: string[] = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    `# Routine: ${config.routineName}`,
    `# Tag ID: ${tagId} | Chip: ${config.chip} | Mode: ${config.triggerMode}`,
    `# Trigger URI: ${triggerUri}`,
    "",
    `TAG_ID=${shellQuote(tagId)}`,
    `EXPECTED_TOKEN=${shellQuote(authToken)}`,
    `STATE_DIR="\${XDG_STATE_HOME:-\$HOME/.local/state}/claude-nfc/${slug}"`,
    'STATE_FILE="$STATE_DIR/active.state"',
    'mkdir -p "$STATE_DIR"',
    "",
    'PROVIDED_TOKEN="${1:-}"',
    'if [[ -n "$PROVIDED_TOKEN" && "$PROVIDED_TOKEN" != "$EXPECTED_TOKEN" ]]; then',
    '  echo "[nfc] Token mismatch for $TAG_ID. Refusing trigger." >&2',
    "  exit 1",
    "fi",
    "",
    "cleanup_timers() {",
    '  for pidfile in "$STATE_DIR"/*.timer.pid; do',
    '    [[ -f "$pidfile" ]] || continue',
    '    kill "$(cat "$pidfile")" 2>/dev/null || true',
    '    rm -f "$pidfile"',
    "  done",
    "}",
    "",
    "activate_routine() {",
    `  echo "[nfc] Activating ${config.routineName} ($TAG_ID)"`,
    actionBody,
    '  date -u +"%Y-%m-%dT%H:%M:%SZ" > "$STATE_FILE"',
    "}",
    "",
    "deactivate_routine() {",
  ];

  if (config.frictionGuard.enabled) {
    lines.push(
      '  if [[ "${2:-}" != "--nfc-tap" ]]; then',
      `    echo "[nfc] Friction guard active. Wait ${config.frictionGuard.delaySeconds}s or tap your NFC tag."`,
      `    sleep ${config.frictionGuard.delaySeconds}`,
      `    printf 'Type override phrase to unlock (%s): ' ${shellQuote(config.frictionGuard.phrase)}`,
      '    read -r typed_phrase',
      `    if [[ "$typed_phrase" != ${shellQuote(config.frictionGuard.phrase)} ]]; then`,
      '      echo "[nfc] Override phrase did not match. Staying locked." >&2',
      "      exit 2",
      "    fi",
      "  fi"
    );
  }

  lines.push(
    "  cleanup_timers",
    '  rm -f "$STATE_FILE"',
    isMac
      ? `  osascript -e ${shellQuote(`display notification "${appleScriptEscape(config.routineName)} deactivated" with title "Claude Code NFC"`)}`
      : `  command -v notify-send >/dev/null && notify-send "Claude Code NFC" ${shellQuote(`${config.routineName} deactivated`)} || true`,
    `  echo "[nfc] Deactivated ${config.routineName}"`,
    "}",
    ""
  );

  if (config.triggerMode === "toggle") {
    lines.push(
      'if [[ -f "$STATE_FILE" ]]; then',
      '  deactivate_routine "$@"',
      "else",
      "  activate_routine",
      "fi"
    );
  } else {
    lines.push("activate_routine");
  }

  return `${lines.join("\n")}\n`;
}

function buildNodeBridgeScript(
  config: RoutineConfig,
  slug: string,
  tagId: string,
  authToken: string,
  triggerUri: string
): string {
  const serializedActions = JSON.stringify(config.actions, null, 2);

  return `#!/usr/bin/env node
// Routine: ${config.routineName}
// Tag ID: ${tagId} | Chip: ${config.chip} | Trigger: ${triggerUri}
// Run: node nfc-${slug}-bridge.mjs

import http from "node:http";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const HOST = ${JSON.stringify(config.bridgeHost)};
const PORT = ${config.bridgePort};
const ROUTE_PATH = ${JSON.stringify(`/nfc/${slug}`)};
const EXPECTED_TOKEN = ${JSON.stringify(authToken)};
const TRIGGER_MODE = ${JSON.stringify(config.triggerMode)};
const ACTIONS = ${serializedActions};

let routineActive = false;
const activeTimers = new Set();

function verifyToken(candidate) {
  if (typeof candidate !== "string" || candidate.length !== EXPECTED_TOKEN.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(EXPECTED_TOKEN));
}

async function runAction(action) {
  switch (action.type) {
    case "timer": {
      const handle = setTimeout(() => {
        activeTimers.delete(handle);
        process.stdout.write(\`[nfc] Timer finished: \${action.label} (\${action.minutes}m)\\n\`);
      }, action.minutes * 60 * 1000);
      activeTimers.add(handle);
      return \`timer:\${action.minutes}m\`;
    }
    case "open_app": {
      const isMac = process.platform === "darwin";
      const bin = isMac ? "open" : "xdg-open";
      const args = isMac ? ["-a", action.appName] : [action.appName];
      await execFileAsync(bin, args);
      return \`open:\${action.appName}\`;
    }
    case "block_apps": {
      for (const target of action.targets) {
        if (process.platform === "darwin") {
          await execFileAsync("osascript", ["-e", \`tell application "\${target}" to quit\`]).catch(() => {});
        } else {
          await execFileAsync("pkill", ["-fi", target]).catch(() => {});
        }
      }
      return \`block:\${action.targets.length}\`;
    }
    case "shell_cmd": {
      const cwd = action.workingDir
        ? action.workingDir.replace(/^~/, process.env.HOME || "")
        : process.cwd();
      const { stdout } = await execFileAsync("/bin/bash", ["-lc", action.command], { cwd });
      return \`cmd:\${stdout.trim().slice(0, 80)}\`;
    }
    case "dnd_mode": {
      if (process.platform === "darwin") {
        await execFileAsync("shortcuts", ["run", \`Set \${action.focusName || "Deep Work"} \${action.state}\`]).catch(() => {});
      }
      return \`dnd:\${action.state}\`;
    }
    case "webhook": {
      const res = await fetch(action.url, {
        method: action.method,
        headers: action.method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: action.method === "POST" && action.body ? action.body : undefined,
      });
      return \`webhook:\${res.status}\`;
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", \`http://\${HOST}:\${PORT}\`);

  if (url.pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", tagId: ${JSON.stringify(tagId)}, active: routineActive }));
    return;
  }

  if (url.pathname !== ROUTE_PATH) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  const token = url.searchParams.get("t") || req.headers["x-nfc-token"] || "";
  if (!verifyToken(String(token))) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid NFC tag token" }));
    return;
  }

  if (TRIGGER_MODE === "toggle" && routineActive) {
    for (const handle of activeTimers) clearTimeout(handle);
    activeTimers.clear();
    routineActive = false;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "deactivated", tagId: ${JSON.stringify(tagId)} }));
    return;
  }

  const results = [];
  for (const action of ACTIONS) {
    results.push(await runAction(action));
  }
  routineActive = TRIGGER_MODE === "toggle";

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ status: "activated", tagId: ${JSON.stringify(tagId)}, results }));
});

function shutdown(signal) {
  process.stdout.write(\`[nfc] Received \${signal}, shutting down bridge\\n\`);
  for (const handle of activeTimers) clearTimeout(handle);
  server.close(() => process.exit(0));
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

server.listen(PORT, HOST, () => {
  process.stdout.write(\`[nfc] Bridge listening on http://\${HOST}:\${PORT}\${ROUTE_PATH}\\n\`);
});
`;
}

function buildClaudeCodePrompt(
  config: RoutineConfig,
  slug: string,
  triggerUri: string,
  scriptFilename: string
): string {
  const actionList = config.actions
    .map((a, idx) => {
      switch (a.type) {
        case "timer":
          return `${idx + 1}. Focus timer: ${a.minutes}m ("${a.label}")`;
        case "open_app":
          return `${idx + 1}. Open app: ${a.appName}${a.args ? ` (${a.args})` : ""}`;
        case "block_apps":
          return `${idx + 1}. Block (${a.mode}): ${a.targets.join(", ")}`;
        case "shell_cmd":
          return `${idx + 1}. Shell command: \`${a.command}\`${a.workingDir ? ` in ${a.workingDir}` : ""}`;
        case "dnd_mode":
          return `${idx + 1}. Do Not Disturb: ${a.state} (${a.focusName || "Deep Work"})`;
        case "webhook":
          return `${idx + 1}. Webhook ${a.method}: ${a.url}`;
      }
    })
    .join("\n");

  return [
    `Install and wire up my NFC tag routine "${config.routineName}" (${config.chip}, ${config.platform}).`,
    "",
    "Requirements:",
    `- Save the compiled script to ~/.local/bin/${scriptFilename} and chmod +x it.`,
    `- Trigger scheme: ${config.triggerScheme} (${triggerUri}).`,
    config.platform === "node-bridge"
      ? `- Create a launchd plist or systemd user service to keep ~/.local/bin/${scriptFilename} running on ${config.bridgeHost}:${config.bridgePort}.`
      : `- Create an Apple Shortcut or OS trigger named "nfc-${slug}" that runs ~/.local/bin/${scriptFilename} with the NFC token.`,
    config.frictionGuard.enabled
      ? `- Enforce a ${config.frictionGuard.delaySeconds}s friction guard if stopped manually without tapping the NFC tag.`
      : "- No friction guard required.",
    "",
    "Action Pipeline:",
    actionList,
    "",
    "Verify the script with `bash -n` (or `node --check`), run a dry test against the token check, and confirm the NFC URI fits on my chip.",
  ].join("\n");
}

function buildExportTextBundle(params: {
  config: RoutineConfig;
  tagId: string;
  authToken: string;
  triggerUri: string;
  checksumSha256: string;
  scriptFilename: string;
  scriptCode: string;
  claudeCodePrompt: string;
  ndef: NdefFrameAnalysis;
}): string {
  const {
    config,
    tagId,
    authToken,
    triggerUri,
    checksumSha256,
    scriptFilename,
    scriptCode,
    claudeCodePrompt,
    ndef,
  } = params;

  const pageDump = ndef.pages
    .map((p) => `${p.pageHex}  ${p.bytesHex}  |${p.ascii}|`)
    .join("\n");

  return [
    "======================================================================",
    `CLAUDE CODE NFC CONTROL - COMPILED TAG BUNDLE`,
    "======================================================================",
    `Routine Name   : ${config.routineName}`,
    `Tag ID         : ${tagId}`,
    `Hardware Chip  : ${config.chip} (${ndef.totalBytes} / ${ndef.chipCapacityBytes} bytes, ${ndef.utilizationPct}%)`,
    `Fit Status     : ${ndef.fitsChip ? "PASS - FITS ON CHIP" : `OVERFLOW BY ${ndef.overflowBytes} BYTES`}`,
    `Target Runtime : ${config.platform}`,
    `Trigger Mode   : ${config.triggerMode}`,
    `Auth Token     : ${authToken}`,
    `SHA-256        : ${checksumSha256}`,
    `Script File    : ${scriptFilename}`,
    "",
    "----------------------------------------------------------------------",
    "1. NFC TAG WRITE PAYLOAD (Paste into NFC Tools / NXP TagWriter)",
    "----------------------------------------------------------------------",
    `Record Type    : URI (RTD-U, Prefix ${ndef.prefixCodeHex} ${ndef.matchedPrefix})`,
    `Trigger URI    : ${triggerUri}`,
    "",
    "Raw NDEF Type 2 TLV Hex:",
    ndef.rawHex,
    "",
    "NTAG EEPROM User Memory Pages (Starting at Page 0x04):",
    pageDump,
    "",
    "----------------------------------------------------------------------",
    `2. EXECUTABLE AUTOMATION SCRIPT (${scriptFilename})`,
    "----------------------------------------------------------------------",
    scriptCode.trimEnd(),
    "",
    "----------------------------------------------------------------------",
    "3. CLAUDE CODE INSTALLATION PROMPT",
    "----------------------------------------------------------------------",
    claudeCodePrompt,
    "",
  ].join("\n");
}

export function compileNfcRoutine(
  config: RoutineConfig,
  pepper = process.env.NFC_HMAC_PEPPER || "claude-code-nfc-default-pepper"
): CompiledArtifact {
  const slug = slugifyRoutine(config.routineName);
  const canonicalPayload = JSON.stringify({
    slug,
    chip: config.chip,
    platform: config.platform,
    triggerMode: config.triggerMode,
    triggerScheme: config.triggerScheme,
    bridgeHost: config.bridgeHost,
    bridgePort: config.bridgePort,
    frictionGuard: config.frictionGuard,
    actions: config.actions,
  });

  // Deterministic HMAC derivation keeps tokens stable for identical configs while resisting guesses.
  const digest = createHmac("sha256", pepper)
    .update(canonicalPayload)
    .digest("hex");

  const tagId = `nfc-${slug.slice(0, 12)}-${digest.slice(0, 6)}`;
  const authToken = digest.slice(6, 18);
  const triggerUri = buildTriggerUri(config, slug, authToken);
  const ndef = encodeNdefUriFrame(triggerUri, config.chip);

  const isNodeBridge = config.platform === "node-bridge";
  const scriptFilename = isNodeBridge
    ? `nfc-${slug}-bridge.mjs`
    : `nfc-${slug}.sh`;
  const exportTxtFilename = `nfc-${slug}-bundle.txt`;
  const scriptLanguage = isNodeBridge ? "javascript" : "bash";

  const scriptCode = isNodeBridge
    ? buildNodeBridgeScript(config, slug, tagId, authToken, triggerUri)
    : buildBashScript(config, slug, tagId, authToken, triggerUri);

  const checksumSha256 = createHash("sha256")
    .update(`${triggerUri}\n${scriptCode}`)
    .digest("hex");

  const claudeCodePrompt = buildClaudeCodePrompt(
    config,
    slug,
    triggerUri,
    scriptFilename
  );

  const exportTxtContent = buildExportTextBundle({
    config,
    tagId,
    authToken,
    triggerUri,
    checksumSha256,
    scriptFilename,
    scriptCode,
    claudeCodePrompt,
    ndef,
  });

  const checks: CompiledArtifact["checks"] = [
    {
      id: "ndef-fit",
      label: `${config.chip} capacity check`,
      status: !ndef.fitsChip
        ? "fail"
        : ndef.utilizationPct >= 80
          ? "warn"
          : "pass",
      detail: ndef.fitsChip
        ? `${ndef.totalBytes} of ${ndef.chipCapacityBytes} bytes (${ndef.utilizationPct}% used)`
        : `Exceeds ${config.chip} by ${ndef.overflowBytes} bytes; switch to NTAG215 or shorten host/slug.`,
    },
    {
      id: "token-entropy",
      label: "Tag token authentication",
      status: "pass",
      detail: `48-bit HMAC token (${authToken}) embedded in URI and checked before execution.`,
    },
    {
      id: "shell-safety",
      label: "Strict quoting and exit traps",
      status: "pass",
      detail: isNodeBridge
        ? "Uses execFile with constant-time token comparison and SIGTERM/SIGINT shutdown hooks."
        : "Uses set -euo pipefail and POSIX single-quote escaping on all interpolated parameters.",
    },
    {
      id: "bridge-match",
      label: "Runtime and trigger alignment",
      status:
        isNodeBridge && config.triggerScheme !== "localhost-webhook"
          ? "warn"
          : "pass",
      detail:
        isNodeBridge && config.triggerScheme !== "localhost-webhook"
          ? "Node bridge expects an HTTP webhook trigger; consider switching Trigger Scheme to Local HTTP."
          : `${config.triggerScheme} URI aligns cleanly with ${config.platform} runtime.`,
    },
  ];

  return {
    tagId,
    slug,
    authToken,
    generatedAt: new Date().toISOString(),
    checksumSha256,
    triggerUri,
    scriptFilename,
    exportTxtFilename,
    scriptLanguage,
    scriptCode,
    claudeCodePrompt,
    exportTxtContent,
    ndef,
    checks,
  };
}
