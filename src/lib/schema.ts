import { z } from "zod";

export const TAG_CHIPS = {
  NTAG213: {
    id: "NTAG213",
    label: "NTAG213",
    usableBytes: 144,
    userPages: 36,
    typicalCost: "$0.35",
  },
  NTAG215: {
    id: "NTAG215",
    label: "NTAG215",
    usableBytes: 504,
    userPages: 126,
    typicalCost: "$0.65",
  },
  NTAG216: {
    id: "NTAG216",
    label: "NTAG216",
    usableBytes: 888,
    userPages: 222,
    typicalCost: "$1.10",
  },
} as const;

export const TagChipSchema = z.enum(["NTAG213", "NTAG215", "NTAG216"]);
export type TagChip = z.infer<typeof TagChipSchema>;

export const PlatformSchema = z.enum(["macos", "linux", "node-bridge"]);
export type Platform = z.infer<typeof PlatformSchema>;

export const TriggerModeSchema = z.enum(["toggle", "oneshot"]);
export type TriggerMode = z.infer<typeof TriggerModeSchema>;

export const TriggerSchemeSchema = z.enum([
  "shortcuts",
  "localhost-webhook",
  "custom-uri",
]);
export type TriggerScheme = z.infer<typeof TriggerSchemeSchema>;

const safeNameRegex = /^[\w\s./+-]+$/;

export const TimerActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("timer"),
  minutes: z.coerce.number().int().min(1).max(480),
  label: z.string().trim().min(1, "Timer label is required").max(80),
  notify: z.boolean().default(true),
});

export const OpenAppActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("open_app"),
  appName: z
    .string()
    .trim()
    .min(1, "Application name is required")
    .max(80)
    .regex(safeNameRegex, "Use letters, numbers, spaces, dots, or hyphens"),
  args: z.string().trim().max(160).optional().default(""),
});

export const BlockAppsActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("block_apps"),
  targets: z
    .array(z.string().trim().min(1).max(80))
    .min(1, "Add at least one app or domain to block")
    .max(12),
  mode: z.enum(["quit", "hosts-block"]).default("quit"),
});

export const ShellCmdActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("shell_cmd"),
  command: z
    .string()
    .trim()
    .min(1, "Command cannot be empty")
    .max(400)
    .refine((cmd) => !cmd.includes("\0"), "Command contains invalid null bytes"),
  workingDir: z.string().trim().max(200).optional().default(""),
});

export const DndModeActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("dnd_mode"),
  state: z.enum(["on", "off", "toggle"]),
  focusName: z.string().trim().max(60).optional().default("Deep Work"),
});

export const WebhookActionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.literal("webhook"),
  url: z
    .string()
    .trim()
    .url("Enter a valid http:// or https:// URL")
    .refine(
      (u) => u.startsWith("http://") || u.startsWith("https://"),
      "Only http:// and https:// webhooks are supported"
    ),
  method: z.enum(["POST", "GET"]).default("POST"),
  body: z.string().trim().max(500).optional().default(""),
});

export const NfcActionSchema = z.discriminatedUnion("type", [
  TimerActionSchema,
  OpenAppActionSchema,
  BlockAppsActionSchema,
  ShellCmdActionSchema,
  DndModeActionSchema,
  WebhookActionSchema,
]);

export type NfcAction = z.infer<typeof NfcActionSchema>;

export const FrictionGuardSchema = z.object({
  enabled: z.boolean().default(false),
  delaySeconds: z.coerce.number().int().min(5).max(120).default(30),
  phrase: z
    .string()
    .trim()
    .min(3, "Override phrase must be at least 3 characters")
    .max(80)
    .default("I choose to end my focus block early"),
});

export const RoutineConfigSchema = z.object({
  routineName: z
    .string()
    .trim()
    .min(2, "Routine name must be at least 2 characters")
    .max(64, "Routine name must be 64 characters or fewer"),
  chip: TagChipSchema.default("NTAG215"),
  platform: PlatformSchema.default("macos"),
  triggerMode: TriggerModeSchema.default("toggle"),
  triggerScheme: TriggerSchemeSchema.default("shortcuts"),
  bridgeHost: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9.-]+$/, "Host must be a valid IP or hostname")
    .default("127.0.0.1"),
  bridgePort: z.coerce.number().int().min(1024).max(65535).default(8787),
  frictionGuard: FrictionGuardSchema.default({
    enabled: false,
    delaySeconds: 30,
    phrase: "I choose to end my focus block early",
  }),
  actions: z
    .array(NfcActionSchema)
    .min(1, "Add at least one action to compile an NFC routine")
    .max(15, "Maximum 15 actions per NFC routine"),
});

export type RoutineConfig = z.infer<typeof RoutineConfigSchema>;

export const InspectNdefSchema = z.object({
  input: z.string().trim().min(1, "Enter an NDEF hex dump or URI to inspect").max(4096),
  chip: TagChipSchema.default("NTAG215"),
});

export type InspectNdefInput = z.infer<typeof InspectNdefSchema>;

export function slugifyRoutine(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned || "nfc-routine";
}

export function sanitizeExportFilename(filename: string, fallbackExt = ".txt"): string {
  const base = filename
    .trim()
    .replace(/\.\./g, "")
    .replace(/[/\\]+/g, "-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  if (!base) {
    return `nfc-routine-bundle${fallbackExt}`;
  }
  return base.includes(".") ? base : `${base}${fallbackExt}`;
}
