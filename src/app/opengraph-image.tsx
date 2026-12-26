import { ImageResponse } from "next/og";

export const alt = "Claude Code NFC Control - NFC Tag Routine Compiler and NDEF Payload Studio";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F7F8FA",
          color: "#13171F",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "10px",
              border: "2px solid #0F4C81",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "16px",
                height: "16px",
                borderRadius: "4px",
                backgroundColor: "#0F4C81",
              }}
            />
          </div>
          <span style={{ fontSize: "24px", fontWeight: 600, color: "#555E6B" }}>
            claude-code-nfc
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "900px" }}>
          <div style={{ fontSize: "62px", fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.02em" }}>
            Claude Code NFC Control
          </div>
          <div style={{ fontSize: "28px", color: "#555E6B", lineHeight: 1.4 }}>
            Compile $1 NTAG213/215/216 tags into signed NDEF binary frames, shell scripts, and local webhook bridges.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #DCDFE5",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#555E6B",
          }}
        >
          <div style={{ display: "flex", gap: "24px" }}>
            <span>NDEF Type 2 TLV Encoder</span>
            <span>NTAG213 / 215 / 216</span>
            <span>macOS / Linux / Node Bridge</span>
          </div>
          <span style={{ color: "#0F4C81", fontWeight: 600 }}>68 / 504 B</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
