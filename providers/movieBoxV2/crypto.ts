// Pure-JS crypto & request signing for MovieBox v58 Mobile BFF (zero Node built-ins).

const SECRET_KEY_DEFAULT_B64 =
  "NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw==";
const SECRET_KEY_ALT_B64 =
  "WHFuMm5uTzQxL0w5Mm8xaXVYaFNMSFRiWHZZNFo1Wlo2Mm04bVNMQQ==";
const CLIENT_BUILD_SALT =
  "03d4b741632d136bc23e2de4c6adcdb7712f1980b619c183221801730bbd0410oneroom";

const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64DecodeBytes(input: string): Uint8Array {
  const clean = String(input || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/[^A-Za-z0-9+/=]/g, "");
  const padded =
    clean.length % 4 === 0 ? clean : clean + "=".repeat(4 - (clean.length % 4));
  const out: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c1 = B64_CHARS.indexOf(padded[i]);
    const c2 = B64_CHARS.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === "=" ? -1 : B64_CHARS.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === "=" ? -1 : B64_CHARS.indexOf(padded[i + 3]);
    if (c1 < 0 || c2 < 0) break;
    out.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) out.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) out.push(((c3 & 3) << 6) | c4);
  }
  return new Uint8Array(out);
}

export function base64EncodeBytes(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const has2 = i + 1 < bytes.length;
    const has3 = i + 2 < bytes.length;
    const b2 = has2 ? bytes[i + 1] : 0;
    const b3 = has3 ? bytes[i + 2] : 0;
    out += B64_CHARS[b1 >> 2];
    out += B64_CHARS[((b1 & 3) << 4) | (b2 >> 4)];
    out += has2 ? B64_CHARS[((b2 & 15) << 2) | (b3 >> 6)] : "=";
    out += has3 ? B64_CHARS[b3 & 63] : "=";
  }
  return out;
}

export function utf8Bytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + ((code & 0x3ff) << 10) + (next & 0x3ff);
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 0x80) out += String.fromCharCode(b);
    else if (b < 0xe0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[++i] & 0x3f));
    } else if (b < 0xf0 && i + 2 < bytes.length) {
      out += String.fromCharCode(
        ((b & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f),
      );
    } else if (i + 3 < bytes.length) {
      const cp =
        ((b & 0x07) << 18) |
        ((bytes[++i] & 0x3f) << 12) |
        ((bytes[++i] & 0x3f) << 6) |
        (bytes[++i] & 0x3f);
      const u = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff));
    }
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    out += h.length === 1 ? `0${h}` : h;
  }
  return out;
}

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K: number[] = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000),
);

function rotl(x: number, n: number): number {
  return (x << n) | (x >>> (32 - n));
}

export function md5Bytes(input: Uint8Array): Uint8Array {
  const len = input.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(input);
  buf[len] = 0x80;
  const lo = bitLen >>> 0;
  const hi = Math.floor(bitLen / 0x100000000) >>> 0;
  buf[paddedLen - 8] = lo & 0xff;
  buf[paddedLen - 7] = (lo >>> 8) & 0xff;
  buf[paddedLen - 6] = (lo >>> 16) & 0xff;
  buf[paddedLen - 5] = (lo >>> 24) & 0xff;
  buf[paddedLen - 4] = hi & 0xff;
  buf[paddedLen - 3] = (hi >>> 8) & 0xff;
  buf[paddedLen - 2] = (hi >>> 16) & 0xff;
  buf[paddedLen - 1] = (hi >>> 24) & 0xff;

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const M = new Uint32Array(16);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      const k = offset + j * 4;
      M[j] =
        buf[k] | (buf[k + 1] << 8) | (buf[k + 2] << 16) | (buf[k + 3] << 24);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotl(F, MD5_S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const words = [a0, b0, c0, d0];
  for (let i = 0; i < 4; i++) {
    out[i * 4] = words[i] & 0xff;
    out[i * 4 + 1] = (words[i] >>> 8) & 0xff;
    out[i * 4 + 2] = (words[i] >>> 16) & 0xff;
    out[i * 4 + 3] = (words[i] >>> 24) & 0xff;
  }
  return out;
}

export function md5Hex(input: Uint8Array | string): string {
  return bytesToHex(md5Bytes(typeof input === "string" ? utf8Bytes(input) : input));
}

export function hmacMd5Bytes(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key;
  if (k.length > blockSize) {
    k = md5Bytes(k);
  }
  const ipad = new Uint8Array(blockSize + msg.length);
  const opad = new Uint8Array(blockSize + 16);
  for (let i = 0; i < blockSize; i++) {
    const b = i < k.length ? k[i] : 0;
    ipad[i] = b ^ 0x36;
    opad[i] = b ^ 0x5c;
  }
  ipad.set(msg, blockSize);
  const inner = md5Bytes(ipad);
  opad.set(inner, blockSize);
  return md5Bytes(opad);
}

const SECRET_DEFAULT_BYTES = base64DecodeBytes(
  bytesToUtf8(base64DecodeBytes(SECRET_KEY_DEFAULT_B64)),
);
const SECRET_ALT_BYTES = base64DecodeBytes(
  bytesToUtf8(base64DecodeBytes(SECRET_KEY_ALT_B64)),
);

export function generateXClientToken(timestamp?: number): string {
  const ts = String(timestamp ?? Date.now());
  const reversed = ts.split("").reverse().join("");
  return `${ts},${md5Hex(reversed)}`;
}

export function generateClientBuild(timestamp?: number): string {
  const now = timestamp ?? Date.now();
  const sec = Math.floor(now / 1000);
  const micro = String((now % 1000) * 1000).padStart(6, "0");
  const rand = Math.floor(Math.random() * 1000);
  const id = `${sec}${micro}${rand}`;
  return `${id}.${md5Hex(CLIENT_BUILD_SALT + id)}`;
}

export function generateDeviceId(): string {
  let out = "";
  for (let i = 0; i < 32; i++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

function buildCanonicalString(
  method: string,
  accept: string,
  contentType: string,
  url: string,
  body: string | null,
  timestamp: number,
): string {
  const noHash = url.split("#")[0];
  const qIndex = noHash.indexOf("?");
  const withoutQuery = qIndex >= 0 ? noHash.slice(0, qIndex) : noHash;
  const queryRaw = qIndex >= 0 ? noHash.slice(qIndex + 1) : "";
  const pathMatch = /^https?:\/\/[^/]+(\/.*)?$/i.exec(withoutQuery);
  const path = pathMatch && pathMatch[1] ? pathMatch[1] : withoutQuery.startsWith("/") ? withoutQuery : "/";

  let canonicalQuery = "";
  if (queryRaw) {
    const map = new Map<string, string[]>();
    for (const part of queryRaw.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const rawK = eq >= 0 ? part.slice(0, eq) : part;
      const rawV = eq >= 0 ? part.slice(eq + 1) : "";
      let k = rawK;
      let v = rawV;
      try {
        k = decodeURIComponent(rawK.replace(/\+/g, " "));
      } catch {}
      try {
        v = decodeURIComponent(rawV.replace(/\+/g, " "));
      } catch {}
      const list = map.get(k) || [];
      list.push(v);
      map.set(k, list);
    }
    const keys = Array.from(map.keys()).sort();
    canonicalQuery = keys
      .map((k) => (map.get(k) || []).map((v) => `${k}=${v}`).join("&"))
      .join("&");
  }

  const canonicalUrl = canonicalQuery ? `${path}?${canonicalQuery}` : path;
  let bodyHash = "";
  let bodyLength = "";
  if (body !== null && body !== undefined) {
    const bytes = utf8Bytes(body);
    bodyLength = String(bytes.length);
    const trimmed = bytes.length > 102400 ? bytes.subarray(0, 102400) : bytes;
    bodyHash = md5Hex(trimmed);
  }

  return `${method.toUpperCase()}\n${accept}\n${contentType}\n${bodyLength}\n${timestamp}\n${bodyHash}\n${canonicalUrl}`;
}

export function generateXTrSignature(params: {
  method: string;
  accept?: string;
  contentType?: string;
  url: string;
  body?: string | null;
  useAltKey?: boolean;
  timestamp?: number;
}): string {
  const ts = params.timestamp ?? Date.now();
  const canonical = buildCanonicalString(
    params.method,
    params.accept ?? "",
    params.contentType ?? "",
    params.url,
    params.body ?? null,
    ts,
  );
  const keyBytes = params.useAltKey ? SECRET_ALT_BYTES : SECRET_DEFAULT_BYTES;
  const sig = hmacMd5Bytes(keyBytes, utf8Bytes(canonical));
  return `${ts}|2|${base64EncodeBytes(sig)}`;
}
