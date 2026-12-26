import type { NdefFrameAnalysis } from "@/lib/ndef";

interface NdefMemoryBarProps {
  ndef: NdefFrameAnalysis;
}

export function NdefMemoryBar({ ndef }: NdefMemoryBarProps) {
  const tlvPct = Math.min(100, (ndef.tlvOverheadBytes / ndef.chipCapacityBytes) * 100);
  const headerPct = Math.min(
    100 - tlvPct,
    (ndef.ndefHeaderBytes / ndef.chipCapacityBytes) * 100
  );
  const payloadPct = Math.min(
    100 - tlvPct - headerPct,
    (ndef.uriPayloadBytes / ndef.chipCapacityBytes) * 100
  );

  const statusTone = !ndef.fitsChip
    ? {
        badge: "bg-err-soft text-err border-err/25",
        bar: "bg-err",
        label: `Overflow by ${ndef.overflowBytes} B`,
      }
    : ndef.utilizationPct >= 80
      ? {
          badge: "bg-warn-soft text-warn border-warn/25",
          bar: "bg-warn",
          label: `Tight fit (${ndef.utilizationPct}%)`,
        }
      : {
          badge: "bg-ok-soft text-ok border-ok/25",
          bar: "bg-accent",
          label: `Fits ${ndef.chip} (${ndef.utilizationPct}%)`,
        };

  return (
    <div className="border-b border-rule px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink">
            EEPROM Byte Budget
          </span>
          <span className="font-mono text-xs text-ink-muted">
            {ndef.totalBytes} / {ndef.chipCapacityBytes} B
          </span>
        </div>
        <span
          className={`inline-flex items-center rounded-xs border px-2 py-0.5 font-mono text-xs font-medium ${statusTone.badge}`}
        >
          {statusTone.label}
        </span>
      </div>

      <div
        className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
        role="progressbar"
        aria-valuenow={Math.min(ndef.totalBytes, ndef.chipCapacityBytes)}
        aria-valuemin={0}
        aria-valuemax={ndef.chipCapacityBytes}
        aria-label={`NFC tag memory usage: ${ndef.totalBytes} of ${ndef.chipCapacityBytes} bytes`}
      >
        <div
          style={{ width: `${Math.max(tlvPct, 1.5)}%` }}
          className="h-full bg-ink-muted/60 transition-[width] duration-200 ease-out"
          title={`TLV framing: ${ndef.tlvOverheadBytes} B`}
        />
        <div
          style={{ width: `${Math.max(headerPct, 2)}%` }}
          className="h-full bg-ink/70 transition-[width] duration-200 ease-out"
          title={`NDEF record header: ${ndef.ndefHeaderBytes} B`}
        />
        <div
          style={{ width: `${payloadPct}%` }}
          className={`h-full transition-[width] duration-200 ease-out ${statusTone.bar}`}
          title={`URI payload: ${ndef.uriPayloadBytes} B`}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-ink-muted">
        <span>TLV: {ndef.tlvOverheadBytes} B</span>
        <span>Header: {ndef.ndefHeaderBytes} B</span>
        <span>Payload: {ndef.uriPayloadBytes} B</span>
        <span>Prefix: {ndef.prefixCodeHex}</span>
      </div>
    </div>
  );
}
