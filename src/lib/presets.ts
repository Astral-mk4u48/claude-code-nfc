import type { RoutineConfig } from "./schema";

export interface RoutinePreset {
  id: string;
  label: string;
  summary: string;
  config: RoutineConfig;
}

export const STARTER_PRESETS: ReadonlyArray<RoutinePreset> = [
  {
    id: "deep-work-lock",
    label: "Deep Work Lock-In",
    summary: "90m focus timer, quit Slack and Discord, enable DND, open Cursor and Warp with 30s friction guard.",
    config: {
      routineName: "Deep Work Lock-In",
      chip: "NTAG215",
      platform: "macos",
      triggerMode: "toggle",
      triggerScheme: "shortcuts",
      bridgeHost: "127.0.0.1",
      bridgePort: 8787,
      frictionGuard: {
        enabled: true,
        delaySeconds: 30,
        phrase: "I choose to end my focus block early",
      },
      actions: [
        {
          id: "act-dnd-1",
          type: "dnd_mode",
          state: "toggle",
          focusName: "Deep Work",
        },
        {
          id: "act-block-1",
          type: "block_apps",
          targets: ["Slack", "Discord", "Messages"],
          mode: "quit",
        },
        {
          id: "act-open-1",
          type: "open_app",
          appName: "Cursor",
          args: "",
        },
        {
          id: "act-open-2",
          type: "open_app",
          appName: "Warp",
          args: "",
        },
        {
          id: "act-timer-1",
          type: "timer",
          minutes: 90,
          label: "Deep Work Sprint",
          notify: true,
        },
      ],
    },
  },
  {
    id: "morning-standup",
    label: "Morning Standup",
    summary: "Open Linear and terminal, run git briefing with Claude Code CLI, start a 15m standup timer.",
    config: {
      routineName: "Morning Standup",
      chip: "NTAG213",
      platform: "macos",
      triggerMode: "oneshot",
      triggerScheme: "shortcuts",
      bridgeHost: "127.0.0.1",
      bridgePort: 8787,
      frictionGuard: {
        enabled: false,
        delaySeconds: 20,
        phrase: "Skip standup briefing",
      },
      actions: [
        {
          id: "act-open-3",
          type: "open_app",
          appName: "Linear",
          args: "",
        },
        {
          id: "act-shell-1",
          type: "shell_cmd",
          command: "git fetch --all --prune && git status -sb",
          workingDir: "~/Projects",
        },
        {
          id: "act-shell-2",
          type: "shell_cmd",
          command: 'claude -p "Summarize commits from the last 24h in 3 bullet points"',
          workingDir: "~/Projects",
        },
        {
          id: "act-timer-2",
          type: "timer",
          minutes: 15,
          label: "Standup Check-In",
          notify: true,
        },
      ],
    },
  },
  {
    id: "desk-wrap-bridge",
    label: "Desk Wrap-Up Bridge",
    summary: "Local Node HTTP webhook daemon for NTAG215 tap: check git status, reset DND, trigger desk lamp off.",
    config: {
      routineName: "Desk Wrap-Up Bridge",
      chip: "NTAG215",
      platform: "node-bridge",
      triggerMode: "oneshot",
      triggerScheme: "localhost-webhook",
      bridgeHost: "192.168.1.42",
      bridgePort: 8787,
      frictionGuard: {
        enabled: false,
        delaySeconds: 15,
        phrase: "Cancel wrap-up",
      },
      actions: [
        {
          id: "act-shell-3",
          type: "shell_cmd",
          command: "git status --porcelain",
          workingDir: "~/Projects",
        },
        {
          id: "act-dnd-2",
          type: "dnd_mode",
          state: "off",
          focusName: "Deep Work",
        },
        {
          id: "act-webhook-1",
          type: "webhook",
          url: "http://homeassistant.local:8123/api/webhook/desk-lights-off",
          method: "POST",
          body: '{"scene":"evening_off"}',
        },
        {
          id: "act-block-2",
          type: "block_apps",
          targets: ["Slack", "Cursor"],
          mode: "quit",
        },
      ],
    },
  },
];
