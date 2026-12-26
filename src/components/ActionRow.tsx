"use client";

import {
  IconArrowDown,
  IconArrowUp,
  IconTrash,
} from "@tabler/icons-react";
import type { NfcAction } from "@/lib/schema";

interface ActionRowProps {
  action: NfcAction;
  index: number;
  total: number;
  onChange: (next: NfcAction) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

const ACTION_LABELS: Record<NfcAction["type"], string> = {
  timer: "Focus Timer",
  open_app: "Launch App",
  block_apps: "Block Targets",
  shell_cmd: "Shell Command",
  dnd_mode: "Do Not Disturb",
  webhook: "HTTP Webhook",
};

const inputBase =
  "min-h-10 w-full rounded-md border border-rule bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 transition-colors duration-150 ease-out focus:border-accent focus:outline-none";

export function ActionRow({
  action,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: ActionRowProps) {
  return (
    <div className="border-b border-rule py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">
            {index + 1}.
          </span>
          <span className="rounded-xs bg-surface-subtle px-2 py-0.5 text-xs font-medium text-ink">
            {ACTION_LABELS[action.type]}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move ${ACTION_LABELS[action.type]} up`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 ease-out hover:bg-surface-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <IconArrowUp size={16} stroke={1.5} />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label={`Move ${ACTION_LABELS[action.type]} down`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 ease-out hover:bg-surface-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <IconArrowDown size={16} stroke={1.5} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${ACTION_LABELS[action.type]}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 ease-out hover:bg-err-soft hover:text-err"
          >
            <IconTrash size={16} stroke={1.5} />
          </button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
        {action.type === "timer" && (
          <>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Minutes
              </label>
              <input
                type="number"
                min={1}
                max={480}
                value={action.minutes}
                onChange={(e) =>
                  onChange({
                    ...action,
                    minutes: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className={`${inputBase} font-mono`}
              />
            </div>
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Timer Label
              </label>
              <input
                type="text"
                value={action.label}
                onChange={(e) => onChange({ ...action, label: e.target.value })}
                placeholder="Deep Work Sprint"
                className={inputBase}
              />
            </div>
          </>
        )}

        {action.type === "open_app" && (
          <>
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Application Name
              </label>
              <input
                type="text"
                value={action.appName}
                onChange={(e) =>
                  onChange({ ...action, appName: e.target.value })
                }
                placeholder="Cursor"
                className={inputBase}
              />
            </div>
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Launch Args (optional)
              </label>
              <input
                type="text"
                value={action.args ?? ""}
                onChange={(e) => onChange({ ...action, args: e.target.value })}
                placeholder="--reuse-window"
                className={`${inputBase} font-mono`}
              />
            </div>
          </>
        )}

        {action.type === "block_apps" && (
          <>
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Targets (comma separated)
              </label>
              <input
                type="text"
                value={action.targets.join(", ")}
                onChange={(e) =>
                  onChange({
                    ...action,
                    targets: e.target.value
                      .split(",")
                      .map((item) => item.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="Slack, Discord, Messages"
                className={inputBase}
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Mode
              </label>
              <select
                value={action.mode}
                onChange={(e) =>
                  onChange({
                    ...action,
                    mode: e.target.value as "quit" | "hosts-block",
                  })
                }
                className={inputBase}
              >
                <option value="quit">Quit apps</option>
                <option value="hosts-block">Block hosts</option>
              </select>
            </div>
          </>
        )}

        {action.type === "shell_cmd" && (
          <>
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Command
              </label>
              <input
                type="text"
                value={action.command}
                onChange={(e) =>
                  onChange({ ...action, command: e.target.value })
                }
                placeholder="git status -sb"
                className={`${inputBase} font-mono text-xs`}
              />
            </div>
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Working Dir
              </label>
              <input
                type="text"
                value={action.workingDir ?? ""}
                onChange={(e) =>
                  onChange({ ...action, workingDir: e.target.value })
                }
                placeholder="~/Projects"
                className={`${inputBase} font-mono text-xs`}
              />
            </div>
          </>
        )}

        {action.type === "dnd_mode" && (
          <>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                State
              </label>
              <select
                value={action.state}
                onChange={(e) =>
                  onChange({
                    ...action,
                    state: e.target.value as "on" | "off" | "toggle",
                  })
                }
                className={inputBase}
              >
                <option value="toggle">Toggle</option>
                <option value="on">Enable</option>
                <option value="off">Disable</option>
              </select>
            </div>
            <div className="sm:col-span-7">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Focus Profile
              </label>
              <input
                type="text"
                value={action.focusName ?? ""}
                onChange={(e) =>
                  onChange({ ...action, focusName: e.target.value })
                }
                placeholder="Deep Work"
                className={inputBase}
              />
            </div>
          </>
        )}

        {action.type === "webhook" && (
          <>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Method
              </label>
              <select
                value={action.method}
                onChange={(e) =>
                  onChange({
                    ...action,
                    method: e.target.value as "POST" | "GET",
                  })
                }
                className={`${inputBase} font-mono`}
              >
                <option value="POST">POST</option>
                <option value="GET">GET</option>
              </select>
            </div>
            <div className="sm:col-span-9">
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Endpoint URL
              </label>
              <input
                type="url"
                value={action.url}
                onChange={(e) => onChange({ ...action, url: e.target.value })}
                placeholder="http://homeassistant.local:8123/api/webhook/desk"
                className={`${inputBase} font-mono text-xs`}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
