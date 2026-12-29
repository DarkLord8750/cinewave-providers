// Pure-JS CryptoJS-compatible AES-256-CBC (EVP_BytesToKey MD5 + "Salted__" prefix).
// No Node built-ins, no npm packages, no eval/Function.

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function utf8ToBytes(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

function bytesToUtf8(bytes: Uint8Array): string {
  let pct = "";
  for (let i = 0; i < bytes.length; i++) {
    pct += `%${bytes[i].toString(16).padStart(2, "0")}`;
  }
  return decodeURIComponent(pct);
}

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? B64[b2 & 63] : "=";
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, "").replace(/=+$/, "");
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = B64.indexOf(clean[i]);
    if (idx < 0) continue;
    buf = (buf << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

// ── MD5 (RFC 1321) ───────────────────────────────────────────────────────────

const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

function md5(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const msg = new Uint8Array(input.length + 1 + padLen + 8);
  msg.set(input);
  msg[input.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(msg.length - 8, bitLen >>> 0, true);
  view.setUint32(msg.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const M = new Uint32Array(16);
  for (let offset = 0; offset < msg.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      M[i] = view.getUint32(offset + i * 4, true);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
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
      const s = MD5_S[i];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, a0, true);
  ov.setUint32(4, b0, true);
  ov.setUint32(8, c0, true);
  ov.setUint32(12, d0, true);
  return out;
}

function evpBytesToKey(
  pass: Uint8Array,
  salt: Uint8Array,
  keyLen: number,
  ivLen: number,
): { key: Uint8Array; iv: Uint8Array } {
  const total = keyLen + ivLen;
  const derived = new Uint8Array(total);
  let pos = 0;
  let prev = new Uint8Array(0);
  while (pos < total) {
    const buf = new Uint8Array(prev.length + pass.length + salt.length);
    buf.set(prev, 0);
    buf.set(pass, prev.length);
    buf.set(salt, prev.length + pass.length);
    prev = md5(buf);
    const take = Math.min(prev.length, total - pos);
    derived.set(prev.subarray(0, take), pos);
    pos += take;
  }
  return {
    key: derived.subarray(0, keyLen),
    iv: derived.subarray(keyLen, total),
  };
}

// ── AES-256 (FIPS 197) ───────────────────────────────────────────────────────

function gmul(a: number, b: number): number {
  let p = 0;
  let aa = a;
  let bb = b;
  for (let i = 0; i < 8; i++) {
    if (bb & 1) p ^= aa;
    const hi = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (hi) aa ^= 0x1b;
    bb >>= 1;
  }
  return p;
}

function ginv(a: number): number {
  if (a === 0) return 0;
  let r = 1;
  let base = a;
  let exp = 254;
  while (exp > 0) {
    if (exp & 1) r = gmul(r, base);
    base = gmul(base, base);
    exp >>= 1;
  }
  return r;
}

function rotl8(x: number, shift: number): number {
  return ((x << shift) | (x >>> (8 - shift))) & 0xff;
}

const SBOX = new Uint8Array(256);
const INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const x = ginv(i);
  const s = x ^ rotl8(x, 1) ^ rotl8(x, 2) ^ rotl8(x, 3) ^ rotl8(x, 4) ^ 0x63;
  SBOX[i] = s;
  INV_SBOX[s] = i;
}

const RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function expandKey256(key: Uint8Array): Uint8Array {
  const Nk = 8;
  const Nb = 4;
  const Nr = 14;
  const w = new Uint8Array(Nb * (Nr + 1) * 4);
  w.set(key.subarray(0, 32), 0);
  const temp = new Uint8Array(4);
  for (let i = Nk; i < Nb * (Nr + 1); i++) {
    const off = (i - 1) * 4;
    temp[0] = w[off];
    temp[1] = w[off + 1];
    temp[2] = w[off + 2];
    temp[3] = w[off + 3];
    if (i % Nk === 0) {
      const t = temp[0];
      temp[0] = SBOX[temp[1]] ^ RCON[i / Nk];
      temp[1] = SBOX[temp[2]];
      temp[2] = SBOX[temp[3]];
      temp[3] = SBOX[t];
    } else if (i % Nk === 4) {
      temp[0] = SBOX[temp[0]];
      temp[1] = SBOX[temp[1]];
      temp[2] = SBOX[temp[2]];
      temp[3] = SBOX[temp[3]];
    }
    const prevOff = (i - Nk) * 4;
    const dstOff = i * 4;
    w[dstOff] = w[prevOff] ^ temp[0];
    w[dstOff + 1] = w[prevOff + 1] ^ temp[1];
    w[dstOff + 2] = w[prevOff + 2] ^ temp[2];
    w[dstOff + 3] = w[prevOff + 3] ^ temp[3];
  }
  return w;
}

function addRoundKey(s: Uint8Array, w: Uint8Array, round: number): void {
  const off = round * 16;
  for (let i = 0; i < 16; i++) s[i] ^= w[off + i];
}

function encryptBlock(input: Uint8Array, w: Uint8Array): Uint8Array {
  const s = new Uint8Array(input);
  addRoundKey(s, w, 0);
  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
    // ShiftRows (column-major)
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t;
    t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    if (round < 14) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        s[i] = gmul(a0, 2) ^ gmul(a1, 3) ^ a2 ^ a3;
        s[i + 1] = a0 ^ gmul(a1, 2) ^ gmul(a2, 3) ^ a3;
        s[i + 2] = a0 ^ a1 ^ gmul(a2, 2) ^ gmul(a3, 3);
        s[i + 3] = gmul(a0, 3) ^ a1 ^ a2 ^ gmul(a3, 2);
      }
    }
    addRoundKey(s, w, round);
  }
  return s;
}

function decryptBlock(input: Uint8Array, w: Uint8Array): Uint8Array {
  const s = new Uint8Array(input);
  addRoundKey(s, w, 14);
  for (let round = 13; round >= 0; round--) {
    // InvShiftRows (column-major)
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; s[2] = s[10]; s[10] = t;
    t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
    for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]];
    addRoundKey(s, w, round);
    if (round > 0) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        s[i] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
        s[i + 1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
        s[i + 2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2, 14) ^ gmul(a3, 11);
        s[i + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9) ^ gmul(a3, 14);
      }
    }
  }
  return s;
}

const SALTED = utf8ToBytes("Salted__");

export function cryptoJsEncrypt(plainText: string, passphrase: string): string {
  const salt = new Uint8Array(8);
  for (let i = 0; i < 8; i++) salt[i] = Math.floor(Math.random() * 256) & 0xff;
  const { key, iv } = evpBytesToKey(utf8ToBytes(passphrase), salt, 32, 16);
  const w = expandKey256(key);

  const plain = utf8ToBytes(plainText);
  const pad = 16 - (plain.length % 16);
  const padded = new Uint8Array(plain.length + pad);
  padded.set(plain);
  for (let i = plain.length; i < padded.length; i++) padded[i] = pad;

  const out = new Uint8Array(16 + padded.length);
  out.set(SALTED, 0);
  out.set(salt, 8);
  let prev = new Uint8Array(iv);
  const block = new Uint8Array(16);
  for (let off = 0; off < padded.length; off += 16) {
    for (let i = 0; i < 16; i++) block[i] = padded[off + i] ^ prev[i];
    const enc = encryptBlock(block, w);
    out.set(enc, 16 + off);
    prev = enc;
  }
  return bytesToBase64(out);
}

export function cryptoJsDecrypt(b64: string, passphrase: string): string | null {
  try {
    const raw = base64ToBytes(b64);
    if (raw.length < 32 || (raw.length - 16) % 16 !== 0) return null;
    for (let i = 0; i < 8; i++) {
      if (raw[i] !== SALTED[i]) return null;
    }
    const salt = raw.subarray(8, 16);
    const body = raw.subarray(16);
    const { key, iv } = evpBytesToKey(utf8ToBytes(passphrase), salt, 32, 16);
    const w = expandKey256(key);

    const out = new Uint8Array(body.length);
    let prev: Uint8Array = iv;
    for (let off = 0; off < body.length; off += 16) {
      const cipherBlock = body.subarray(off, off + 16);
      const dec = decryptBlock(cipherBlock, w);
      for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
      prev = cipherBlock;
    }
    const pad = out[out.length - 1];
    if (pad < 1 || pad > 16 || pad > out.length) return null;
    for (let i = out.length - pad; i < out.length; i++) {
      if (out[i] !== pad) return null;
    }
    return bytesToUtf8(out.subarray(0, out.length - pad));
  } catch {
    return null;
  }
}
