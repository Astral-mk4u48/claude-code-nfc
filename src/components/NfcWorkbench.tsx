"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconDownload,
  IconFileText,
  IconKeyboard,
  IconPlus,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import type { CompiledArtifact } from "@/lib/compiler";
import type { DecodedNdefResult } from "@/lib/ndef";
import { STARTER_PRESETS } from "@/lib/presets";
import {
  TAG_CHIPS,
  sanitizeExportFilename,
  type NfcAction,
  type Platform,
  type RoutineConfig,
  type TagChip,
  type TriggerMode,
  type TriggerScheme,
} from "@/lib/schema";
import { ActionRow } from "./ActionRow";
import { NdefMemoryBar } from "./NdefMemoryBar";
import { NfcLogo } from "./NfcLogo";
import { ShortcutModal } from "./ShortcutModal";

interface NfcWorkbenchProps {
  initialConfig: RoutineConfig;
  initialArtifact: CompiledArtifact;
}

type OutputTab = "script" | "ndef" | "prompt" | "inspector";

function createDefaultAction(type: NfcAction["type"]): NfcAction {
  const id = `act-${type}-${Date.now().toString(36).slice(-4)}`;
  switch (type) {
    case "timer":
      return { id, type: "timer", minutes: 45, label: "Focus Block", notify: true };
    case "open_app":
      return { id, type: "open_app", appName: "Cursor", args: "" };
    case "block_apps":
      return { id, type: "block_apps", targets: ["Slack", "Discord"], mode: "quit" };
    case "shell_cmd":
      return { id, type: "shell_cmd", command: "git status -sb", workingDir: "~/Projects" };
    case "dnd_mode":
      return { id, type: "dnd_mode", state: "toggle", focusName: "Deep Work" };
    case "webhook":
      return {
        id,
        type: "webhook",
        url: "http://homeassistant.local:8123/api/webhook/focus-on",
        method: "POST",
        body: '{"mode":"focus"}',
      };
  }
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const safeName = sanitizeExportFilename(filename);
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fieldClass =
  "min-h-10 w-full rounded-md border border-rule bg-surface px-3 py-2 text-sm text-ink transition-colors duration-150 ease-out focus:border-accent focus:outline-none";

export function NfcWorkbench({
  initialConfig,
  initialArtifact,
}: NfcWorkbenchProps) {
  const [config, setConfig] = useState<RoutineConfig>(initialConfig);
  const [activePresetId, setActivePresetId] = useState<string>(
    STARTER_PRESETS[0]?.id ?? ""
  );
  const [artifact, setArtifact] = useState<CompiledArtifact | null>(
    initialArtifact
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<
    Array<{ path: string; message: string }>
  >([]);
  const [shakeName, setShakeName] = useState(false);

  const [activeTab, setActiveTab] = useState<OutputTab>("script");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportedTxt, setExportedTxt] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // NDEF Inspector state
  const [inspectInput, setInspectInput] = useState<string>(
    initialArtifact.ndef.rawHex
  );
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectResult, setInspectResult] = useState<DecodedNdefResult | null>(
    null
  );

  const addMenuRef = useRef<HTMLDivElement>(null);

  const updateConfig = useCallback(
    (updater: (prev: RoutineConfig) => RoutineConfig) => {
      setConfig((prev) => updater(prev));
      setIsDirty(true);
      setCompileError(null);
      setValidationErrors([]);
    },
    []
  );

  const handleGenerate = useCallback(
    async (overrideConfig?: RoutineConfig) => {
      const target = overrideConfig ?? config;

      if (target.routineName.trim().length < 2) {
        setShakeName(true);
        window.setTimeout(() => setShakeName(false), 240);
      }

      setIsCompiling(true);
      setCompileError(null);
      setValidationErrors([]);

      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(target),
        });
        const data = (await res.json()) as {
          artifact?: CompiledArtifact;
          error?: string;
          details?: Array<{ path: string; message: string }>;
        };

        if (!res.ok || !data.artifact) {
          setCompileError(data.error || "Unable to compile NFC routine.");
          setValidationErrors(data.details ?? []);
          return;
        }

        setArtifact(data.artifact);
        setInspectInput(data.artifact.ndef.rawHex);
        setIsDirty(false);
      } catch {
        setCompileError(
          "Network error while contacting /api/generate. Check connection and retry."
        );
      } finally {
        setIsCompiling(false);
      }
    },
    [config]
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = STARTER_PRESETS.find((item) => item.id === presetId);
      if (!preset) return;
      setActivePresetId(preset.id);
      const cloned: RoutineConfig = JSON.parse(JSON.stringify(preset.config));
      setConfig(cloned);
      setCompileError(null);
      setValidationErrors([]);
      void handleGenerate(cloned);
    },
    [handleGenerate]
  );

  const handleClearRoutine = useCallback(() => {
    setActivePresetId("");
    setConfig((prev) => ({
      ...prev,
      routineName: "Custom NFC Routine",
      actions: [],
    }));
    setArtifact(null);
    setCompileError(null);
    setValidationErrors([]);
    setIsDirty(true);
  }, []);

  const getActiveCopyText = useCallback((): string => {
    if (!artifact) return "";
    if (activeTab === "ndef") return artifact.ndef.rawHex;
    if (activeTab === "prompt") return artifact.claudeCodePrompt;
    return artifact.scriptCode;
  }, [activeTab, artifact]);

  const handleCopy = useCallback(async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      setCompileError("Clipboard access denied by browser permissions.");
    }
  }, []);

  const handleExportTxt = useCallback(() => {
    if (!artifact) return;
    triggerFileDownload(
      artifact.exportTxtFilename,
      artifact.exportTxtContent,
      "text/plain;charset=utf-8"
    );
    setExportedTxt(true);
    window.setTimeout(() => setExportedTxt(false), 1800);
  }, [artifact]);

  const handleDownloadScript = useCallback(() => {
    if (!artifact) return;
    const mime =
      artifact.scriptLanguage === "javascript"
        ? "text/javascript;charset=utf-8"
        : "text/x-shellscript;charset=utf-8";
    triggerFileDownload(artifact.scriptFilename, artifact.scriptCode, mime);
  }, [artifact]);

  const handleInspectNdef = useCallback(async () => {
    setInspectLoading(true);
    setInspectError(null);
    try {
      const res = await fetch("/api/inspect-ndef", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: inspectInput, chip: config.chip }),
      });
      const data = (await res.json()) as {
        result?: DecodedNdefResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setInspectError(data.error || "Failed to inspect NDEF frame.");
        setInspectResult(null);
        return;
      }
      setInspectResult(data.result);
    } catch {
      setInspectError("Network error while contacting /api/inspect-ndef.");
    } finally {
      setInspectLoading(false);
    }
  }, [config.chip, inspectInput]);

  // Close anchored dropdown when clicking outside
  useEffect(() => {
    if (!addMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        addMenuRef.current &&
        !addMenuRef.current.contains(event.target as Node)
      ) {
        setAddMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [addMenuOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        void handleGenerate();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (event.key === "Escape") {
        setAddMenuOpen(false);
        setShortcutsOpen(false);
        return;
      }

      if (isEditing) return;

      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (event.key.toLowerCase() === "g") {
        event.preventDefault();
        void handleGenerate();
      } else if (event.key.toLowerCase() === "e" && artifact) {
        event.preventDefault();
        handleExportTxt();
      } else if (event.key.toLowerCase() === "c" && artifact) {
        event.preventDefault();
        void handleCopy("active", getActiveCopyText());
      } else if (event.key === "1" && STARTER_PRESETS[0]) {
        event.preventDefault();
        handleSelectPreset(STARTER_PRESETS[0].id);
      } else if (event.key === "2" && STARTER_PRESETS[1]) {
        event.preventDefault();
        handleSelectPreset(STARTER_PRESETS[1].id);
      } else if (event.key === "3" && STARTER_PRESETS[2]) {
        event.preventDefault();
        handleSelectPreset(STARTER_PRESETS[2].id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    artifact,
    getActiveCopyText,
    handleCopy,
    handleExportTxt,
    handleGenerate,
    handleSelectPreset,
  ]);

  const canGenerate = config.actions.length > 0 && !isCompiling;

  return (
    <div className="min-h-[100svh] bg-canvas text-ink">
      <header className="border-b border-rule bg-surface">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-rule bg-canvas text-accent">
              <NfcLogo className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-[-0.02em] text-ink sm:text-lg">
                Claude Code NFC Control
              </h1>
              <p className="hidden text-xs text-ink-muted sm:block">
                Compile $1 NTAG213/215/216 stickers into NDEF frames and executable desk routines.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-rule bg-surface px-3 text-xs font-medium text-ink-muted transition-colors duration-150 ease-out hover:border-rule-strong hover:text-ink"
          >
            <IconKeyboard size={16} stroke={1.5} />
            <span>Shortcuts</span>
            <kbd className="ml-0.5 hidden rounded-xs border border-rule bg-surface-subtle px-1 py-0.5 font-mono text-[10px] text-ink sm:inline">
              ?
            </kbd>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {/* Preset strip: 1-click realistic workflows */}
        <section
          aria-label="Starter presets"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-ink-muted">
              Presets:
            </span>
            {STARTER_PRESETS.map((preset, idx) => {
              const selected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors duration-150 ease-out ${
                    selected
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-rule bg-surface text-ink hover:border-rule-strong"
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-65">
                    {idx + 1}
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleClearRoutine}
            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-2.5 text-xs font-medium text-ink-muted transition-colors duration-150 ease-out hover:bg-surface-subtle hover:text-ink"
          >
            Clear Actions
          </button>
        </section>

        {/* Primary two-column workbench */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Tag & Action Composer */}
          <section
            aria-label="NFC Routine Composer"
            className="min-w-0 rounded-lg border border-rule bg-surface lg:col-span-5"
          >
            <div className="border-b border-rule px-4 py-3 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Tag Configuration
                </h2>
                <span className="font-mono text-xs text-ink-muted">
                  {TAG_CHIPS[config.chip].usableBytes} B user EEPROM
                </span>
              </div>
            </div>

            <div className="space-y-4 px-4 py-4 sm:px-5">
              {/* Routine Name */}
              <div>
                <label
                  htmlFor="routine-name"
                  className="mb-1 block text-xs font-medium text-ink-muted"
                >
                  Routine Name
                </label>
                <input
                  id="routine-name"
                  type="text"
                  value={config.routineName}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      routineName: e.target.value,
                    }))
                  }
                  placeholder="Deep Work Lock-In"
                  className={`${fieldClass} ${shakeName ? "animate-input-shake border-err" : ""}`}
                />
              </div>

              {/* Hardware Chip Selector */}
              <div>
                <span className="mb-1 block text-xs font-medium text-ink-muted">
                  NFC Hardware Chip
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(TAG_CHIPS) as TagChip[]).map((chipId) => {
                    const spec = TAG_CHIPS[chipId];
                    const selected = config.chip === chipId;
                    return (
                      <button
                        key={chipId}
                        type="button"
                        onClick={() =>
                          updateConfig((prev) => ({ ...prev, chip: chipId }))
                        }
                        className={`flex min-h-10 flex-col items-start justify-center rounded-md border px-2.5 py-1.5 text-left transition-colors duration-150 ease-out ${
                          selected
                            ? "border-accent bg-accent-soft text-accent"
                            : "border-rule bg-surface text-ink hover:border-rule-strong"
                        }`}
                      >
                        <span className="whitespace-nowrap font-mono text-xs font-medium">
                          {spec.label}
                        </span>
                        <span className="whitespace-nowrap font-mono text-[11px] text-ink-muted">
                          {spec.usableBytes} B
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Platform & Trigger Mode */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="target-platform"
                    className="mb-1 block text-xs font-medium text-ink-muted"
                  >
                    Runtime Target
                  </label>
                  <select
                    id="target-platform"
                    value={config.platform}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        platform: e.target.value as Platform,
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="macos">macOS (Bash + AppleScript)</option>
                    <option value="linux">Linux (Bash + xdg)</option>
                    <option value="node-bridge">Node Local HTTP Bridge</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trigger-mode"
                    className="mb-1 block text-xs font-medium text-ink-muted"
                  >
                    Tap Behavior
                  </label>
                  <select
                    id="trigger-mode"
                    value={config.triggerMode}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        triggerMode: e.target.value as TriggerMode,
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="toggle">Toggle (Tap on / Tap off)</option>
                    <option value="oneshot">One-Shot (Run on tap)</option>
                  </select>
                </div>
              </div>

              {/* Trigger Scheme */}
              <div>
                <label
                  htmlFor="trigger-scheme"
                  className="mb-1 block text-xs font-medium text-ink-muted"
                >
                  NDEF Trigger Scheme
                </label>
                <select
                  id="trigger-scheme"
                  value={config.triggerScheme}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      triggerScheme: e.target.value as TriggerScheme,
                    }))
                  }
                  className={fieldClass}
                >
                  <option value="shortcuts">
                    Apple Shortcuts URI (shortcuts://run-shortcut)
                  </option>
                  <option value="localhost-webhook">
                    Local HTTP Webhook (http://host:port/nfc/...)
                  </option>
                  <option value="custom-uri">
                    Custom URI Handler (claudenfc://...)
                  </option>
                </select>
              </div>

              {config.triggerScheme === "localhost-webhook" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="bridge-host"
                      className="mb-1 block text-xs font-medium text-ink-muted"
                    >
                      Bridge Host / LAN IP
                    </label>
                    <input
                      id="bridge-host"
                      type="text"
                      value={config.bridgeHost}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          bridgeHost: e.target.value,
                        }))
                      }
                      className={`${fieldClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="bridge-port"
                      className="mb-1 block text-xs font-medium text-ink-muted"
                    >
                      Port
                    </label>
                    <input
                      id="bridge-port"
                      type="number"
                      min={1024}
                      max={65535}
                      value={config.bridgePort}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          bridgePort: Number(e.target.value) || 8787,
                        }))
                      }
                      className={`${fieldClass} font-mono`}
                    />
                  </div>
                </div>
              )}

              {/* Anti-bypass friction guard */}
              <div className="border-t border-rule pt-4">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-ink">
                      Anti-Bypass Friction Guard
                    </span>
                    <span className="block text-xs text-ink-muted">
                      Require a cooldown wait and phrase to cancel without tapping the tag.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.frictionGuard.enabled}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        frictionGuard: {
                          ...prev.frictionGuard,
                          enabled: e.target.checked,
                        },
                      }))
                    }
                    className="h-5 w-5 shrink-0 accent-accent"
                  />
                </label>

                {config.frictionGuard.enabled && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="guard-delay"
                        className="mb-1 block text-xs font-medium text-ink-muted"
                      >
                        Wait (sec)
                      </label>
                      <input
                        id="guard-delay"
                        type="number"
                        min={5}
                        max={120}
                        value={config.frictionGuard.delaySeconds}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            frictionGuard: {
                              ...prev.frictionGuard,
                              delaySeconds: Math.max(
                                5,
                                Number(e.target.value) || 5
                              ),
                            },
                          }))
                        }
                        className={`${fieldClass} font-mono`}
                      />
                    </div>
                    <div className="sm:col-span-8">
                      <label
                        htmlFor="guard-phrase"
                        className="mb-1 block text-xs font-medium text-ink-muted"
                      >
                        Override Phrase
                      </label>
                      <input
                        id="guard-phrase"
                        type="text"
                        value={config.frictionGuard.phrase}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            frictionGuard: {
                              ...prev.frictionGuard,
                              phrase: e.target.value,
                            },
                          }))
                        }
                        className={fieldClass}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Action Pipeline */}
              <div className="border-t border-rule pt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">
                      Action Pipeline
                    </h3>
                    <p className="font-mono text-xs text-ink-muted">
                      {config.actions.length}{" "}
                      {config.actions.length === 1 ? "step" : "steps"}
                    </p>
                  </div>

                  <div className="relative" ref={addMenuRef}>
                    <button
                      type="button"
                      onClick={() => setAddMenuOpen((prev) => !prev)}
                      disabled={config.actions.length >= 15}
                      aria-expanded={addMenuOpen}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-rule bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:border-rule-strong disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <IconPlus size={15} stroke={1.5} />
                      <span>Add Action</span>
                    </button>

                    {addMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 z-20 mt-1.5 w-48 origin-top-right rounded-md border border-rule bg-surface py-1 shadow-overlay"
                      >
                        {(
                          [
                            ["timer", "Focus Timer"],
                            ["open_app", "Launch App"],
                            ["block_apps", "Block Distractions"],
                            ["shell_cmd", "Shell Command"],
                            ["dnd_mode", "Do Not Disturb"],
                            ["webhook", "HTTP Webhook"],
                          ] as const
                        ).map(([actionType, label]) => (
                          <button
                            key={actionType}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              updateConfig((prev) => ({
                                ...prev,
                                actions: [
                                  ...prev.actions,
                                  createDefaultAction(actionType),
                                ],
                              }));
                              setAddMenuOpen(false);
                            }}
                            className="flex min-h-10 w-full items-center px-3 text-left text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-surface-subtle"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {config.actions.length === 0 ? (
                  <div className="rounded-md border border-dashed border-rule-strong bg-canvas px-4 py-6 text-left">
                    <p className="text-sm font-medium text-ink">
                      No actions in pipeline
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Add at least one action or load a preset above before generating NFC code.
                    </p>
                  </div>
                ) : (
                  <div>
                    {config.actions.map((action, idx) => (
                      <ActionRow
                        key={action.id}
                        action={action}
                        index={idx}
                        total={config.actions.length}
                        onChange={(next) =>
                          updateConfig((prev) => ({
                            ...prev,
                            actions: prev.actions.map((item, i) =>
                              i === idx ? next : item
                            ),
                          }))
                        }
                        onMove={(dir) =>
                          updateConfig((prev) => {
                            const nextIdx = idx + dir;
                            if (nextIdx < 0 || nextIdx >= prev.actions.length) {
                              return prev;
                            }
                            const list = [...prev.actions];
                            const current = list[idx];
                            const swap = list[nextIdx];
                            if (!current || !swap) return prev;
                            list[idx] = swap;
                            list[nextIdx] = current;
                            return { ...prev, actions: list };
                          })
                        }
                        onRemove={() =>
                          updateConfig((prev) => ({
                            ...prev,
                            actions: prev.actions.filter((_, i) => i !== idx),
                          }))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Primary CTA Footer */}
            <div className="border-t border-rule bg-surface-subtle/60 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-ink-muted">
                  {config.actions.length === 0
                    ? "Add an action to enable compilation"
                    : isDirty
                      ? "Unsaved edits pending compile"
                      : "Compiled output matches current routine"}
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={!canGenerate}
                  className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors duration-150 ease-out hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isCompiling ? (
                    <>
                      <IconRefresh
                        size={16}
                        stroke={1.5}
                        className="animate-spin"
                      />
                      <span>Compiling...</span>
                    </>
                  ) : (
                    <>
                      <IconCode size={16} stroke={1.5} />
                      <span>Generate Code</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Right: Compiled Output & NDEF Studio */}
          <section
            aria-label="Compiled NFC Output"
            className="flex min-w-0 flex-col rounded-lg border border-rule bg-surface lg:col-span-7"
          >
            {/* Error Banner */}
            {compileError && (
              <div
                role="alert"
                className="border-b border-err/25 bg-err-soft px-4 py-3 sm:px-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-err">
                      Compilation failed
                    </p>
                    <p className="mt-0.5 text-xs text-ink">{compileError}</p>
                    {validationErrors.length > 1 && (
                      <ul className="mt-1.5 list-disc pl-4 font-mono text-xs text-ink-muted">
                        {validationErrors.slice(0, 4).map((err) => (
                          <li key={`${err.path}-${err.message}`}>
                            {err.path}: {err.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md border border-err/30 bg-surface px-3 text-xs font-medium text-err hover:bg-err-soft"
                  >
                    Retry Compile
                  </button>
                </div>
              </div>
            )}

            {/* Loading State */}
            {isCompiling && !artifact ? (
              <div className="flex flex-1 flex-col justify-center p-6">
                <p className="text-sm font-medium text-ink">
                  Compiling NFC payload and automation script...
                </p>
                <div className="mt-3 space-y-2">
                  <div className="h-3 w-3/4 rounded-xs bg-surface-subtle" />
                  <div className="h-3 w-full rounded-xs bg-surface-subtle" />
                  <div className="h-3 w-5/6 rounded-xs bg-surface-subtle" />
                </div>
              </div>
            ) : !artifact ? (
              /* Empty State */
              <div className="flex flex-1 flex-col items-start justify-center p-6 sm:p-8">
                <h2 className="text-base font-semibold text-ink">
                  No compiled NFC routine yet
                </h2>
                <p className="mt-1 max-w-md text-sm text-ink-muted">
                  Configure your tag chip and add one or more actions on the left, then click Generate Code to produce the NDEF hex payload, executable script, and downloadable .txt bundle.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    STARTER_PRESETS[0] && handleSelectPreset(STARTER_PRESETS[0].id)
                  }
                  className="mt-4 inline-flex min-h-10 items-center whitespace-nowrap rounded-md border border-rule bg-surface px-3.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:border-rule-strong"
                >
                  Load Deep Work Preset
                </button>
              </div>
            ) : (
              <>
                {/* Memorable Focal Element: Live NDEF Tag EEPROM Memory Bar */}
                <NdefMemoryBar ndef={artifact.ndef} />

                {/* Output Tabs + Action Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2.5 sm:px-5">
                  <div
                    role="tablist"
                    aria-label="Compiled output views"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {(
                      [
                        ["script", "Script"],
                        ["ndef", "NDEF Hex"],
                        ["prompt", "Claude Prompt"],
                        ["inspector", "Inspector"],
                      ] as const
                    ).map(([tabId, label]) => {
                      const active = activeTab === tabId;
                      return (
                        <button
                          key={tabId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveTab(tabId)}
                          className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors duration-150 ease-out ${
                            active
                              ? "bg-accent-soft text-accent"
                              : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy("active", getActiveCopyText())
                      }
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-rule bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:border-rule-strong"
                    >
                      {copiedKey === "active" ? (
                        <>
                          <IconCheck
                            size={15}
                            stroke={1.5}
                            className="text-ok"
                          />
                          <span className="text-ok">Copied</span>
                        </>
                      ) : (
                        <>
                          <IconCopy size={15} stroke={1.5} />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleExportTxt}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-accent/35 bg-accent-soft px-3 text-xs font-semibold text-accent transition-colors duration-150 ease-out hover:bg-accent hover:text-accent-ink"
                    >
                      {exportedTxt ? (
                        <>
                          <IconCheck size={15} stroke={1.5} />
                          <span>Exported TXT</span>
                        </>
                      ) : (
                        <>
                          <IconFileText size={15} stroke={1.5} />
                          <span>Export TXT</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadScript}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-rule bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:border-rule-strong"
                    >
                      <IconDownload size={15} stroke={1.5} />
                      <span>Download Script</span>
                    </button>
                  </div>
                </div>

                {/* Trigger URI strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-canvas/70 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium text-ink-muted">
                      NFC Tag Trigger URI (write to sticker via NFC Tools or NXP TagWriter)
                    </span>
                    <code className="mt-0.5 block truncate font-mono text-xs text-ink">
                      {artifact.triggerUri}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy("uri", artifact.triggerUri)}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-rule bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:border-rule-strong"
                  >
                    {copiedKey === "uri" ? (
                      <>
                        <IconCheck size={14} stroke={1.5} className="text-ok" />
                        <span className="text-ok">Copied URI</span>
                      </>
                    ) : (
                      <>
                        <IconCopy size={14} stroke={1.5} />
                        <span>Copy URI</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Tab Panel Content */}
                <div className="flex-1 p-4 sm:p-5">
                  {activeTab === "script" && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-muted">
                        <span>{artifact.scriptFilename}</span>
                        <span>
                          tag: {artifact.tagId} | sha256:{" "}
                          {artifact.checksumSha256.slice(0, 12)}
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-md border border-rule bg-surface-code">
                        <pre className="max-h-[440px] max-w-full overflow-auto p-4 font-mono text-xs leading-relaxed text-ink-code">
                          <code>{artifact.scriptCode}</code>
                        </pre>
                      </div>

                      {/* Verification Checks */}
                      <div className="border-t border-rule pt-3">
                        <h3 className="mb-2 text-xs font-semibold text-ink">
                          Compile Verification Checks
                        </h3>
                        <ul className="divide-y divide-rule">
                          {artifact.checks.map((check) => (
                            <li
                              key={check.id}
                              className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-block rounded-xs px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${
                                    check.status === "pass"
                                      ? "bg-ok-soft text-ok"
                                      : check.status === "warn"
                                        ? "bg-warn-soft text-warn"
                                        : "bg-err-soft text-err"
                                  }`}
                                >
                                  {check.status}
                                </span>
                                <span className="font-medium text-ink">
                                  {check.label}
                                </span>
                              </div>
                              <span className="text-ink-muted">
                                {check.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {activeTab === "ndef" && (
                    <div className="space-y-4">
                      <div>
                        <span className="text-xs font-semibold text-ink">
                          Raw Type 2 TLV Hex Stream
                        </span>
                        <div className="mt-1.5 overflow-x-auto rounded-md border border-rule bg-surface-code p-3.5 font-mono text-xs leading-relaxed text-ink-code">
                          {artifact.ndef.rawHex}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            NTAG User Memory Pages (4 bytes per page from 0x04)
                          </span>
                          <span className="font-mono text-xs text-ink-muted">
                            {artifact.ndef.pages.length} pages written
                          </span>
                        </div>
                        <div className="max-h-72 overflow-auto rounded-md border border-rule">
                          <table className="w-full border-collapse text-left font-mono text-xs">
                            <thead className="sticky top-0 border-b border-rule bg-surface-subtle text-ink-muted">
                              <tr>
                                <th className="px-3 py-2 font-medium">Page</th>
                                <th className="px-3 py-2 font-medium">
                                  Hex Bytes
                                </th>
                                <th className="px-3 py-2 font-medium">ASCII</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-rule bg-surface">
                              {artifact.ndef.pages.map((row) => (
                                <tr key={row.pageHex}>
                                  <td className="px-3 py-1.5 text-accent">
                                    {row.pageHex}
                                  </td>
                                  <td className="px-3 py-1.5 text-ink">
                                    {row.bytesHex}
                                  </td>
                                  <td className="px-3 py-1.5 text-ink-muted">
                                    {row.ascii}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === "prompt" && (
                    <div className="space-y-3">
                      <p className="text-xs text-ink-muted">
                        Paste this specification into Claude Code in your terminal to install the script, configure permissions, and wire your OS trigger automatically.
                      </p>
                      <div className="overflow-hidden rounded-md border border-rule bg-canvas">
                        <pre className="max-h-[440px] max-w-full overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-ink">
                          {artifact.claudeCodePrompt}
                        </pre>
                      </div>
                    </div>
                  )}

                  {activeTab === "inspector" && (
                    <div className="space-y-4">
                      <div>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="ndef-inspect-input"
                            className="text-xs font-semibold text-ink"
                          >
                            Paste NDEF Type 2 Hex Dump or URI
                          </label>
                          <button
                            type="button"
                            onClick={() => setInspectInput(artifact.ndef.rawHex)}
                            className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-2 text-xs font-medium text-accent hover:bg-accent-soft"
                          >
                            Load Generated Hex
                          </button>
                        </div>
                        <textarea
                          id="ndef-inspect-input"
                          rows={4}
                          value={inspectInput}
                          onChange={(e) => setInspectInput(e.target.value)}
                          placeholder="03 2B D1 01 27 55 00 ... FE"
                          className="w-full rounded-md border border-rule bg-surface p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleInspectNdef()}
                          disabled={inspectLoading || !inspectInput.trim()}
                          className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors duration-150 ease-out hover:bg-accent-hover disabled:opacity-45"
                        >
                          <IconSearch size={15} stroke={1.5} />
                          <span>
                            {inspectLoading ? "Inspecting..." : "Inspect Frame"}
                          </span>
                        </button>
                        <span className="font-mono text-xs text-ink-muted">
                          Validating against {config.chip} (
                          {TAG_CHIPS[config.chip].usableBytes} B)
                        </span>
                      </div>

                      {inspectError && (
                        <div
                          role="alert"
                          className="rounded-md border border-err/25 bg-err-soft px-3.5 py-2.5 text-xs text-err"
                        >
                          {inspectError}
                        </div>
                      )}

                      {inspectResult && (
                        <div className="rounded-md border border-rule bg-canvas p-4">
                          {!inspectResult.valid ? (
                            <p className="text-xs font-medium text-err">
                              Decode error: {inspectResult.error}
                            </p>
                          ) : (
                            <div className="space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-ok">
                                  Valid {inspectResult.mode.toUpperCase()} NDEF URI Record
                                </span>
                                <span className="font-mono text-ink-muted">
                                  {inspectResult.analysis?.totalBytes} /{" "}
                                  {inspectResult.analysis?.chipCapacityBytes} B
                                </span>
                              </div>
                              <div>
                                <span className="text-ink-muted">
                                  Decoded URI:
                                </span>
                                <code className="mt-0.5 block break-all rounded-xs bg-surface px-2 py-1 font-mono text-ink">
                                  {inspectResult.uri}
                                </code>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <ShortcutModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
