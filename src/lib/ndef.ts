import { TAG_CHIPS, type TagChip } from "./schema";

// NFC Forum URI Record Type Definition (RTD-URI) prefix codes.
// Order matters: longer prefixes must match before shorter ones (e.g. https://www. before https://).
const URI_PREFIX_TABLE: ReadonlyArray<{ code: number; prefix: string }> = [
  { code: 0x01, prefix: "http://www." },
  { code: 0x02, prefix: "https://www." },
  { code: 0x03, prefix: "http://" },
  { code: 0x04, prefix: "https://" },
  { code: 0x05, prefix: "tel:" },
  { code: 0x06, prefix: "mailto:" },
  { code: 0x07, prefix: "ftp://anonymous:anonymous@" },
  { code: 0x08, prefix: "ftp://ftp." },
  { code: 0x09, prefix: "ftps://" },
  { code: 0x0a, prefix: "sftp://" },
  { code: 0x0b, prefix: "smb://" },
  { code: 0x0c, prefix: "nfs://" },
  { code: 0x0d, prefix: "ftp://" },
  { code: 0x0e, prefix: "dav://" },
  { code: 0x0f, prefix: "news:" },
  { code: 0x10, prefix: "telnet://" },
  { code: 0x11, prefix: "imap:" },
  { code: 0x12, prefix: "rtsp://" },
  { code: 0x13, prefix: "urn:" },
  { code: 0x14, prefix: "pop:" },
  { code: 0x15, prefix: "sip:" },
  { code: 0x16, prefix: "sips:" },
  { code: 0x17, prefix: "tftp:" },
  { code: 0x18, prefix: "btspp://" },
  { code: 0x19, prefix: "btl2cap://" },
  { code: 0x1a, prefix: "btgoep://" },
  { code: 0x1b, prefix: "tcpobex://" },
  { code: 0x1c, prefix: "irdaobex://" },
  { code: 0x1d, prefix: "file://" },
  { code: 0x1e, prefix: "urn:epc:id:" },
  { code: 0x1f, prefix: "urn:epc:tag:" },
  { code: 0x20, prefix: "urn:epc:pat:" },
  { code: 0x21, prefix: "urn:epc:raw:" },
  { code: 0x22, prefix: "urn:epc:" },
  { code: 0x23, prefix: "urn:nfc:" },
];

export interface NdefPageRow {
  pageHex: string;
  bytesHex: string;
  ascii: string;
}

export interface NdefFrameAnalysis {
  uri: string;
  chip: TagChip;
  prefixCodeHex: string;
  matchedPrefix: string;
  shortRecord: boolean;
  tlvOverheadBytes: number;
  ndefHeaderBytes: number;
  uriPayloadBytes: number;
  totalBytes: number;
  chipCapacityBytes: number;
  utilizationPct: number;
  fitsChip: boolean;
  overflowBytes: number;
  rawHex: string;
  pages: NdefPageRow[];
}

export interface DecodedNdefResult {
  valid: boolean;
  mode: "hex" | "uri";
  uri: string;
  error?: string;
  analysis?: NdefFrameAnalysis;
}

function toHexByte(byte: number): string {
  return byte.toString(16).toUpperCase().padStart(2, "0");
}

function buildNtagPages(bytes: Uint8Array): NdefPageRow[] {
  const pages: NdefPageRow[] = [];
  // NTAG21x user memory begins at EEPROM page 0x04 (4 bytes per page).
  for (let offset = 0; offset < bytes.length; offset += 4) {
    const pageIndex = 4 + Math.floor(offset / 4);
    const slice = [
      bytes[offset] ?? 0x00,
      bytes[offset + 1] ?? 0x00,
      bytes[offset + 2] ?? 0x00,
      bytes[offset + 3] ?? 0x00,
    ];
    const bytesHex = slice.map(toHexByte).join(" ");
    const ascii = slice
      .map((b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : "."))
      .join("");
    pages.push({
      pageHex: `0x${toHexByte(pageIndex)}`,
      bytesHex,
      ascii,
    });
  }
  return pages;
}

export function encodeNdefUriFrame(uri: string, chip: TagChip): NdefFrameAnalysis {
  const encoder = new TextEncoder();
  let prefixCode = 0x00;
  let matchedPrefix = "";
  let remainder = uri;

  for (const entry of URI_PREFIX_TABLE) {
    if (uri.startsWith(entry.prefix)) {
      prefixCode = entry.code;
      matchedPrefix = entry.prefix;
      remainder = uri.slice(entry.prefix.length);
      break;
    }
  }

  const remainderBytes = encoder.encode(remainder);
  // NDEF URI payload = 1 byte prefix identifier code + UTF-8 remainder
  const payloadLength = 1 + remainderBytes.length;
  const shortRecord = payloadLength <= 255;

  const ndefRecord: number[] = [];
  if (shortRecord) {
    // MB=1, ME=1, CF=0, SR=1, IL=0, TNF=0x01 (NFC Forum Well-Known Type)
    ndefRecord.push(0xd1, 0x01, payloadLength, 0x55, prefixCode);
  } else {
    // MB=1, ME=1, CF=0, SR=0, IL=0, TNF=0x01
    ndefRecord.push(
      0xc1,
      0x01,
      (payloadLength >>> 24) & 0xff,
      (payloadLength >>> 16) & 0xff,
      (payloadLength >>> 8) & 0xff,
      payloadLength & 0xff,
      0x55,
      prefixCode
    );
  }

  for (const byte of remainderBytes) {
    ndefRecord.push(byte);
  }

  const ndefHeaderBytes = shortRecord ? 4 : 7;
  const ndefMessageLength = ndefRecord.length;

  // Type 2 Tag TLV block: 0x03 <len> <NDEF Message> 0xFE
  const frame: number[] = [0x03];
  if (ndefMessageLength < 0xff) {
    frame.push(ndefMessageLength);
  } else {
    frame.push(0xff, (ndefMessageLength >>> 8) & 0xff, ndefMessageLength & 0xff);
  }
  for (const byte of ndefRecord) {
    frame.push(byte);
  }
  frame.push(0xfe);

  const tlvOverheadBytes = (ndefMessageLength < 0xff ? 2 : 4) + 1;
  const frameBytes = new Uint8Array(frame);
  const chipCapacityBytes = TAG_CHIPS[chip].usableBytes;
  const totalBytes = frameBytes.length;
  const fitsChip = totalBytes <= chipCapacityBytes;
  const overflowBytes = Math.max(0, totalBytes - chipCapacityBytes);
  const utilizationPct = Math.round((totalBytes / chipCapacityBytes) * 1000) / 10;

  return {
    uri,
    chip,
    prefixCodeHex: `0x${toHexByte(prefixCode)}`,
    matchedPrefix: matchedPrefix || "(none)",
    shortRecord,
    tlvOverheadBytes,
    ndefHeaderBytes,
    uriPayloadBytes: payloadLength,
    totalBytes,
    chipCapacityBytes,
    utilizationPct,
    fitsChip,
    overflowBytes,
    rawHex: Array.from(frameBytes, toHexByte).join(" "),
    pages: buildNtagPages(frameBytes),
  };
}

export function decodeAndInspectNdef(input: string, chip: TagChip): DecodedNdefResult {
  const trimmed = input.trim();
  const compactHex = trimmed.replace(/0x/gi, "").replace(/[\s,:-]+/g, "");
  const looksLikeHex =
    compactHex.length >= 12 &&
    compactHex.length % 2 === 0 &&
    /^[0-9a-fA-F]+$/.test(compactHex) &&
    !trimmed.includes("://");

  if (!looksLikeHex) {
    if (!trimmed) {
      return { valid: false, mode: "uri", uri: "", error: "Input is empty." };
    }
    const analysis = encodeNdefUriFrame(trimmed, chip);
    return { valid: true, mode: "uri", uri: trimmed, analysis };
  }

  const bytes: number[] = [];
  for (let i = 0; i < compactHex.length; i += 2) {
    bytes.push(parseInt(compactHex.slice(i, i + 2), 16));
  }

  // Locate NDEF Message TLV (0x03), skipping optional 0x00 NULL TLVs
  let cursor = 0;
  while (cursor < bytes.length && bytes[cursor] === 0x00) {
    cursor += 1;
  }

  if (bytes[cursor] !== 0x03) {
    return {
      valid: false,
      mode: "hex",
      uri: "",
      error: `Expected Type 2 NDEF TLV tag 0x03 at byte ${cursor}, found 0x${toHexByte(bytes[cursor] ?? 0)}.`,
    };
  }
  cursor += 1;

  let messageLength = bytes[cursor] ?? 0;
  cursor += 1;
  if (messageLength === 0xff) {
    const hi = bytes[cursor];
    const lo = bytes[cursor + 1];
    if (hi === undefined || lo === undefined) {
      return {
        valid: false,
        mode: "hex",
        uri: "",
        error: "Truncated 3-byte TLV length header.",
      };
    }
    messageLength = (hi << 8) | lo;
    cursor += 2;
  }

  if (cursor + messageLength > bytes.length) {
    return {
      valid: false,
      mode: "hex",
      uri: "",
      error: `Declared NDEF message length (${messageLength} B) exceeds provided bytes (${bytes.length - cursor} B available).`,
    };
  }

  const header = bytes[cursor] ?? 0;
  const tnf = header & 0x07;
  const sr = (header & 0x10) !== 0;
  const il = (header & 0x08) !== 0;

  if (tnf !== 0x01) {
    return {
      valid: false,
      mode: "hex",
      uri: "",
      error: `Unsupported TNF 0x${toHexByte(tnf)}. Only NFC Forum Well-Known (0x01) URI records are decoded.`,
    };
  }

  const typeLength = bytes[cursor + 1] ?? 0;
  cursor += 2;

  let payloadLength = 0;
  if (sr) {
    payloadLength = bytes[cursor] ?? 0;
    cursor += 1;
  } else {
    payloadLength =
      (((bytes[cursor] ?? 0) << 24) >>> 0) +
      ((bytes[cursor + 1] ?? 0) << 16) +
      ((bytes[cursor + 2] ?? 0) << 8) +
      (bytes[cursor + 3] ?? 0);
    cursor += 4;
  }

  let idLength = 0;
  if (il) {
    idLength = bytes[cursor] ?? 0;
    cursor += 1;
  }

  const recordTypeBytes = bytes.slice(cursor, cursor + typeLength);
  const recordType = new TextDecoder().decode(new Uint8Array(recordTypeBytes));
  cursor += typeLength + idLength;

  if (recordType !== "U") {
    return {
      valid: false,
      mode: "hex",
      uri: "",
      error: `Expected URI record type "U" (0x55), found "${recordType || "?"}".`,
    };
  }

  if (payloadLength < 1 || cursor + payloadLength > bytes.length) {
    return {
      valid: false,
      mode: "hex",
      uri: "",
      error: "URI record payload is truncated or empty.",
    };
  }

  const prefixCode = bytes[cursor] ?? 0;
  const prefixMatch = URI_PREFIX_TABLE.find((entry) => entry.code === prefixCode);
  const prefix = prefixCode === 0x00 ? "" : prefixMatch?.prefix ?? "";
  const remainder = new TextDecoder().decode(
    new Uint8Array(bytes.slice(cursor + 1, cursor + payloadLength))
  );
  const decodedUri = `${prefix}${remainder}`;
  const analysis = encodeNdefUriFrame(decodedUri, chip);

  return {
    valid: true,
    mode: "hex",
    uri: decodedUri,
    analysis,
  };
}
