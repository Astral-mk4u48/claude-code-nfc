"use client";

import { useEffect } from "react";
import { IconX } from "@tabler/icons-react";

interface ShortcutModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: ReadonlyArray<{ keys: string[]; description: string }> = [
  { keys: ["Cmd/Ctrl", "Enter"], description: "Compile and generate NFC code" },
  { keys: ["G"], description: "Generate code (when not typing)" },
  { keys: ["E"], description: "Export generated bundle as .txt file" },
  { keys: ["C"], description: "Copy active output to clipboard" },
  { keys: ["1", "2", "3"], description: "Load starter preset 1, 2, or 3" },
  { keys: ["?"], description: "Open or close keyboard shortcuts" },
  { keys: ["Esc"], description: "Close open dialog or menu" },
];

export function ShortcutModal({ open, onClose }: ShortcutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4 transition-opacity duration-150 ease-out"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-rule bg-surface shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <h2
            id="shortcuts-dialog-title"
            className="text-sm font-semibold text-ink"
          >
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 ease-out hover:bg-surface-subtle hover:text-ink"
          >
            <IconX size={18} stroke={1.5} />
          </button>
        </div>

        <ul className="divide-y divide-rule px-5 py-2">
          {SHORTCUTS.map((item) => (
            <li
              key={item.description}
              className="flex items-center justify-between gap-4 py-2.5 text-sm"
            >
              <span className="text-ink-muted">{item.description}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded-xs border border-rule bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-ink"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
