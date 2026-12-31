import { OwnerVaultPayload, UserPermissions, UserRole } from '../types/research';

const OWNER_VAULT_STORAGE_KEY = 'alfaed_owner_vault_enc_v1';

export function defaultPermissionsForRole(role: UserRole): UserPermissions {
  if (role === 'owner') {
    return {
      canEditData: true,
      canRunAnalysis: true,
      canExportData: true,
      canManageUsers: true,
      canAccessPrivateLinks: true,
    };
  }
  if (role === 'admin') {
    return {
      canEditData: true,
      canRunAnalysis: true,
      canExportData: true,
      canManageUsers: true,
      canAccessPrivateLinks: false,
    };
  }
  if (role === 'researcher') {
    return {
      canEditData: true,
      canRunAnalysis: true,
      canExportData: true,
      canManageUsers: false,
      canAccessPrivateLinks: false,
    };
  }
  return {
    canEditData: false,
    canRunAnalysis: true,
    canExportData: false,
    canManageUsers: false,
    canAccessPrivateLinks: false,
  };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateSaltHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPasswordLocal(raw: string, salt = 'alfaed_v2'): Promise<string> {
  const salted = `alfaed_statelab_v2::${salt}::${raw}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const enc = new TextEncoder().encode(salted);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(passcode: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function hasEncryptedOwnerVault(): boolean {
  try {
    return Boolean(localStorage.getItem(OWNER_VAULT_STORAGE_KEY));
  } catch {
    return false;
  }
}

export async function saveEncryptedOwnerVault(
  payload: OwnerVaultPayload,
  passcode: string
): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return false;
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passcode, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  const envelope = {
    v: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
  localStorage.setItem(OWNER_VAULT_STORAGE_KEY, JSON.stringify(envelope));
  return true;
}

export async function loadEncryptedOwnerVault(
  passcode: string
): Promise<OwnerVaultPayload | null> {
  const raw = localStorage.getItem(OWNER_VAULT_STORAGE_KEY);
  if (!raw) return null;
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto AES-GCM is unavailable in this environment.');
  }
  const parsed = JSON.parse(raw) as { v: number; salt: string; iv: string; ct: string };
  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ct = base64ToBytes(parsed.ct);
  const key = await deriveAesKey(passcode, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ct as BufferSource
  );
  const decoded = JSON.parse(new TextDecoder().decode(plainBuf)) as OwnerVaultPayload;
  return {
    appsScriptProjectUrl: decoded.appsScriptProjectUrl || '',
    webhookUrl: decoded.webhookUrl || '',
    privateLinks: Array.isArray(decoded.privateLinks) ? decoded.privateLinks : [],
  };
}
