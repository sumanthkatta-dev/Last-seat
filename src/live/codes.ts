// Codes use 32 unambiguous characters (no I, O, 0, 1).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const SHARE_CODE_LENGTH = 8;
export const DRIVER_KEY_LENGTH = 12;

// Must match the regex in database.rules.json.
const SHARE_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

// Cryptographically secure, unbiased (256 % 32 === 0, so no modulo bias).
export const generateCode = (length: number): string => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
};

// Strips spaces/hyphens and upper-cases, so "k7m2-qx9p" works.
export const normalizeCode = (raw: string): string =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const isValidShareCode = (code: string): boolean => SHARE_CODE_RE.test(code);

// "K7M2QX9P" -> "K7M2-QX9P"
export const formatCode = (code: string): string =>
  code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;

const DRIVER_KEY_RE = /^[A-HJ-NP-Z2-9]{12}$/;
export const isValidDriverKey = (key: string): boolean => DRIVER_KEY_RE.test(key);
