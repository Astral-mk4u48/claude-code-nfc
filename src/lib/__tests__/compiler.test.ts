import { describe, expect, it } from "vitest";
import { compileNfcRoutine, shellQuote } from "../compiler";
import { STARTER_PRESETS } from "../presets";
import { sanitizeExportFilename } from "../schema";

describe("NFC routine compiler", () => {
  it("compiles all starter presets with valid NDEF payloads and exportable TXT bundles", () => {
    for (const preset of STARTER_PRESETS) {
      const artifact = compileNfcRoutine(preset.config, "test-pepper");
      expect(artifact.tagId).toMatch(/^nfc-/);
      expect(artifact.authToken).toHaveLength(12);
      expect(artifact.ndef.fitsChip).toBe(true);
      expect(artifact.exportTxtFilename).toMatch(/\.txt$/);
      expect(artifact.exportTxtContent).toContain(artifact.triggerUri);
      expect(artifact.exportTxtContent).toContain(artifact.ndef.rawHex);
      expect(artifact.exportTxtContent).toContain(artifact.scriptCode.trim());
    }
  });

  it("safely single-quotes strings containing apostrophes and shell metacharacters", () => {
    const quoted = shellQuote("Pavan's $(rm -rf /)");
    expect(quoted).toBe("'Pavan'\\''s $(rm -rf /)'");
  });

  it("includes anti-bypass friction guard delay and override phrase when enabled", () => {
    const deepWork = STARTER_PRESETS[0]!.config;
    const artifact = compileNfcRoutine(deepWork, "test-pepper");

    expect(artifact.scriptCode).toContain("sleep 30");
    expect(artifact.scriptCode).toContain(deepWork.frictionGuard.phrase);
    expect(artifact.scriptCode).toContain("set -euo pipefail");
  });

  it("generates a Node HTTP bridge with timingSafeEqual and SIGTERM/SIGINT handlers", () => {
    const bridgePreset = STARTER_PRESETS[2]!.config;
    const artifact = compileNfcRoutine(bridgePreset, "test-pepper");

    expect(artifact.scriptLanguage).toBe("javascript");
    expect(artifact.scriptFilename).toMatch(/\.mjs$/);
    expect(artifact.scriptCode).toContain("crypto.timingSafeEqual");
    expect(artifact.scriptCode).toContain('process.on("SIGTERM"');
    expect(artifact.scriptCode).toContain('process.on("SIGINT"');
  });

  it("sanitizes edge-case export filenames against path traversal and empty inputs", () => {
    expect(sanitizeExportFilename("../../etc/passwd")).toBe("etc-passwd.txt");
    expect(sanitizeExportFilename("   ")).toBe("nfc-routine-bundle.txt");
    expect(sanitizeExportFilename("nfc-deep-work-bundle.txt")).toBe(
      "nfc-deep-work-bundle.txt"
    );
  });
});
