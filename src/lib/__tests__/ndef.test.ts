import { describe, expect, it } from "vitest";
import { decodeAndInspectNdef, encodeNdefUriFrame } from "../ndef";

describe("NDEF Type 2 URI encoder & decoder", () => {
  it("abbreviates http:// with RTD prefix 0x03 and fits NTAG213", () => {
    const uri = "http://192.168.1.42:8787/nfc/deep-work?t=a1b2c3d4e5f6";
    const frame = encodeNdefUriFrame(uri, "NTAG213");

    expect(frame.prefixCodeHex).toBe("0x03");
    expect(frame.matchedPrefix).toBe("http://");
    expect(frame.fitsChip).toBe(true);
    expect(frame.totalBytes).toBeLessThan(144);
    expect(frame.rawHex.startsWith("03 ")).toBe(true);
    expect(frame.rawHex.endsWith(" FE")).toBe(true);

    const decoded = decodeAndInspectNdef(frame.rawHex, "NTAG213");
    expect(decoded.valid).toBe(true);
    expect(decoded.mode).toBe("hex");
    expect(decoded.uri).toBe(uri);
  });

  it("handles custom shortcuts:// scheme with prefix 0x00 and round-trips", () => {
    const uri = "shortcuts://run-shortcut?name=nfc-deep-work&input=deadbeef1234";
    const frame = encodeNdefUriFrame(uri, "NTAG215");

    expect(frame.prefixCodeHex).toBe("0x00");
    expect(frame.shortRecord).toBe(true);
    expect(frame.fitsChip).toBe(true);

    const decoded = decodeAndInspectNdef(frame.rawHex, "NTAG215");
    expect(decoded.valid).toBe(true);
    expect(decoded.uri).toBe(uri);
  });

  it("flags overflow when a long URI exceeds NTAG213 144-byte capacity", () => {
    const longUri = `https://example.org/nfc/${"a".repeat(160)}`;
    const frame = encodeNdefUriFrame(longUri, "NTAG213");

    expect(frame.fitsChip).toBe(false);
    expect(frame.overflowBytes).toBeGreaterThan(0);

    const on215 = encodeNdefUriFrame(longUri, "NTAG215");
    expect(on215.fitsChip).toBe(true);
  });

  it("rejects corrupted NDEF TLV hex gracefully", () => {
    const res = decodeAndInspectNdef("FF 01 02 03 04 05 06", "NTAG215");
    expect(res.valid).toBe(false);
    expect(res.error).toContain("0x03");
  });
});
