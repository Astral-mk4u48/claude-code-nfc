import { beforeEach, describe, expect, it } from "vitest";
import { POST as generatePost } from "@/app/api/generate/route";
import { GET as healthGet } from "@/app/api/healthz/route";
import { POST as inspectPost } from "@/app/api/inspect-ndef/route";
import { STARTER_PRESETS } from "@/lib/presets";
import { checkRateLimit, resetMemoryRateLimiter } from "@/lib/rate-limit";

describe("API routes", () => {
  beforeEach(() => {
    resetMemoryRateLimiter();
  });

  it("GET /api/healthz returns 200 ok", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; checks: { compiler: string } };
    expect(body.status).toBe("ok");
    expect(body.checks.compiler).toBe("ok");
  });

  it("POST /api/generate compiles a valid routine and returns request ID", async () => {
    const req = new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify(STARTER_PRESETS[0]!.config),
    });

    const res = await generatePost(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Request-Id")).toBeTruthy();
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const data = (await res.json()) as {
      artifact: { tagId: string; exportTxtContent: string; ndef: { rawHex: string } };
    };
    expect(data.artifact.tagId).toMatch(/^nfc-/);
    expect(data.artifact.exportTxtContent).toContain("CLAUDE CODE NFC CONTROL");

    // Round-trip inspect the generated NDEF hex via /api/inspect-ndef
    const inspectReq = new Request("http://localhost/api/inspect-ndef", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({ input: data.artifact.ndef.rawHex, chip: "NTAG215" }),
    });
    const inspectRes = await inspectPost(inspectReq);
    expect(inspectRes.status).toBe(200);
    const inspected = (await inspectRes.json()) as { result: { valid: boolean; uri: string } };
    expect(inspected.result.valid).toBe(true);
    expect(inspected.result.uri).toContain("shortcuts://run-shortcut");
  });

  it("POST /api/generate rejects empty actions and malformed JSON with 400", async () => {
    const badJsonReq = new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    const badJsonRes = await generatePost(badJsonReq);
    expect(badJsonRes.status).toBe(400);

    const emptyActionsReq = new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...STARTER_PRESETS[0]!.config, actions: [] }),
    });
    const emptyRes = await generatePost(emptyActionsReq);
    expect(emptyRes.status).toBe(400);
  });

  it("enforces sliding-window rate limits cleanly", async () => {
    const first = await checkRateLimit("test-client", 2, 60_000);
    const second = await checkRateLimit("test-client", 2, 60_000);
    const third = await checkRateLimit("test-client", 2, 60_000);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });
});
