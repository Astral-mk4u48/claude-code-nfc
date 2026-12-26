# Claude Code NFC Control

Compile $1 NTAG213, NTAG215, and NTAG216 NFC tags into verified NDEF binary payloads, executable desktop automation scripts, and Claude Code installation prompts.

## Architecture & Features

I built this tool because wiring a physical NFC sticker to a real desktop productivity routine usually requires hand-calculating NDEF byte limits, escaping AppleScript/Bash quotes, and configuring a local trigger bridge from scratch. Every compilation runs through a shared TypeScript engine exposed via validated Next.js API routes:

- **NDEF Type 2 TLV Encoder & Decoder (`src/lib/ndef.ts`)**: Encodes URIs using NFC Forum RTD-URI prefix abbreviation codes (`0x00` through `0x23`), wraps them in Type 2 TLV framing (`0x03 <len> <record> 0xFE`), maps bytes onto 4-byte NTAG EEPROM pages starting at `0x04`, and decodes raw hex dumps back to URIs.
- **Multi-Runtime Compiler (`src/lib/compiler.ts`)**: Produces POSIX-quoted macOS Bash/AppleScript routines, Linux shell routines, or a standalone Node.js HTTP webhook bridge with constant-time HMAC token verification and `SIGTERM`/`SIGINT` shutdown hooks.
- **Anti-Bypass Friction Guard**: Optional cooldown timer and override phrase check so ending a deep-work session without tapping the physical NFC tag takes deliberate effort.
- **One-Click Presets & TXT Export**: Ships with three realistic workflows (`Deep Work Lock-In`, `Morning Standup`, `Desk Wrap-Up Bridge`) and exports a complete `.txt` bundle (URI, raw NDEF hex, page dump, script, and Claude Code prompt) or standalone `.sh`/`.mjs` script.

```mermaid
flowchart LR
  UI["Workbench UI (Next.js App Router)"] -->|"POST /api/generate (Zod)"| API["API Route + Pino Logger"]
  UI -->|"POST /api/inspect-ndef"| NDEFAPI["NDEF Inspector Route"]
  API --> RL["Rate Limiter (Upstash Redis / Memory Fallback)"]
  API --> COMP["Routine Compiler + HMAC Token"]
  COMP --> NDEF["NDEF Type 2 TLV Frame Encoder"]
  NDEF --> OUT["Executable Script + Hex Pages + .txt Bundle"]
  OUT -->|"Write URI"| TAG["$1 NTAG213 / 215 / 216 Sticker"]
  TAG -->|"Tap Phone"| HOST["macOS Shortcuts / Local Node Bridge"]
```

## Trade-offs & Known Limitations

- **Rate limiting storage**: I wired the rate limiter to Upstash Redis over REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, with an automatic in-memory sliding-window fallback for zero-config local and Hobby deployments. Across multi-region high-throughput nodes without Redis configured, limits are per isolate rather than global.
- **Deterministic HMAC tokens**: Tag tokens derive deterministically via HMAC-SHA256 from the canonical routine config and server pepper (`NFC_HMAC_PEPPER`). That keeps re-compiles stable while tuning scripts, though rotating a compromised physical tag requires changing the routine name or server pepper.
- **Web NFC writing**: Desktop browsers do not expose the Web NFC API, so this utility outputs exact NDEF URIs and Type 2 EEPROM page dumps ready for mobile writers like NFC Tools or NXP TagWriter.

## Local Setup

```bash
git clone https://github.com/Astral-mk4u48/claude-code-nfc.git
cd claude-code-nfc
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. Run verification checks locally:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deployment

- Live App: https://claude-code-nfc.vercel.app
- Health Check: `GET /api/healthz`
- Routine Compiler: `POST /api/generate`
- NDEF Frame Inspector: `POST /api/inspect-ndef`

## License

MIT
