import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const KEY_FILE = path.join(DATA_DIR, '.haq_master.key');

let cachedKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (cachedKey) return cachedKey;

  const envKey = process.env.HAQ_ENCRYPTION_KEY?.trim();
  if (envKey) {
    // Derive a deterministic 32-byte AES-256 key from configured secret
    cachedKey = crypto.createHash('sha256').update(envKey, 'utf8').digest();
    return cachedKey;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(KEY_FILE)) {
    const raw = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      cachedKey = Buffer.from(raw, 'hex');
      return cachedKey;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  cachedKey = generated;
  return cachedKey;
}

export function encryptText(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptText(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('INVALID_ENCRYPTED_PAYLOAD');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function encryptBuffer(plainBuffer: Buffer): {
  ciphertext: Buffer;
  ivHex: string;
  authTagHex: string;
} {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext,
    ivHex: iv.toString('hex'),
    authTagHex: tag.toString('hex'),
  };
}

export function decryptBuffer(
  ciphertext: Buffer,
  ivHex: string,
  authTagHex: string
): Buffer {
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function maskIdNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim();
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

/**
 * Inspects file magic bytes to validate true PDF / JPEG / PNG format.
 */
export function validateFileMagicBytes(
  buf: Buffer,
  declaredMime: string,
  originalFilename: string
): { valid: boolean; detectedMime: string | null; reason: string | null } {
  if (buf.length < 16) {
    return {
      valid: false,
      detectedMime: null,
      reason: 'File appears empty or damaged (too small).',
    };
  }

  const ext = path.extname(originalFilename).toLowerCase();
  const isPdfMagic = buf.subarray(0, 5).toString('ascii') === '%PDF-';
  const isPngMagic =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpegMagic = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

  if (isPdfMagic && (ext === '.pdf' || declaredMime === 'application/pdf')) {
    return { valid: true, detectedMime: 'application/pdf', reason: null };
  }
  if (isPngMagic && (ext === '.png' || declaredMime === 'image/png')) {
    return { valid: true, detectedMime: 'image/png', reason: null };
  }
  if (
    isJpegMagic &&
    (ext === '.jpg' ||
      ext === '.jpeg' ||
      declaredMime === 'image/jpeg' ||
      declaredMime === 'image/jpg')
  ) {
    return { valid: true, detectedMime: 'image/jpeg', reason: null };
  }

  return {
    valid: false,
    detectedMime: null,
    reason:
      'File signature does not match an authentic PDF, PNG, or JPG image. Please upload an unmodified file.',
  };
}
