/**
 * Локальный пароль папки библиотеки: PBKDF2-SHA-256, без plaintext в IDB.
 */

const ITERATIONS = 120_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...view].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error("Некорректный salt/hash");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function derive(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: fromHex(saltHex) as BufferSource,
      iterations: ITERATIONS,
    },
    keyMaterial,
    HASH_BITS,
  );
  return toHex(bits);
}

export interface FolderPasswordSeal {
  salt: string;
  hash: string;
}

export async function sealFolderPassword(password: string): Promise<FolderPasswordSeal> {
  const trimmed = password.trim();
  if (!trimmed) throw new Error("Пароль пустой");
  const salt = randomSalt();
  const hash = await derive(trimmed, salt);
  return { salt, hash };
}

export async function verifyFolderPassword(
  password: string,
  seal: FolderPasswordSeal,
): Promise<boolean> {
  if (!seal.salt || !seal.hash) return false;
  try {
    const next = await derive(password.trim(), seal.salt);
    if (next.length !== seal.hash.length) return false;
    let diff = 0;
    for (let i = 0; i < next.length; i += 1) {
      diff |= next.charCodeAt(i) ^ seal.hash.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export function folderHasPassword(folder: {
  passwordHash?: string | null;
  passwordSalt?: string | null;
}): boolean {
  return Boolean(folder.passwordHash && folder.passwordSalt);
}
