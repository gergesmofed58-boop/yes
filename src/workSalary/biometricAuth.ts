export interface VaultLockConfig {
  passwordHash: string | null;
  biometricEnabled: boolean;
  webauthnCredId: string | null;
  biometricMode: 'native' | 'webauthn' | null;
}

const VAULT_LOCK_STORAGE_KEY = 'hodory_vault_lock_v1';

interface NativeBiometricPlugin {
  isAvailable: () => Promise<{ isAvailable: boolean; biometryType?: number | string }>;
  verifyIdentity: (options: {
    reason?: string;
    title?: string;
    subtitle?: string;
    description?: string;
    useFallback?: boolean;
    maxAttempts?: number;
  }) => Promise<void>;
}

function getNativeBiometricPlugin(): NativeBiometricPlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: { NativeBiometric?: NativeBiometricPlugin };
        };
      }
    ).Capacitor;
    if (!cap) return null;
    const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
    if (!isNative) return null;
    return cap.Plugins?.NativeBiometric ?? null;
  } catch {
    return null;
  }
}

export function loadVaultLockConfig(): VaultLockConfig {
  try {
    const raw = localStorage.getItem(VAULT_LOCK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VaultLockConfig>;
      return {
        passwordHash: typeof parsed.passwordHash === 'string' ? parsed.passwordHash : null,
        biometricEnabled: Boolean(parsed.biometricEnabled),
        webauthnCredId: typeof parsed.webauthnCredId === 'string' ? parsed.webauthnCredId : null,
        biometricMode:
          parsed.biometricMode === 'native' || parsed.biometricMode === 'webauthn'
            ? parsed.biometricMode
            : null,
      };
    }
  } catch {
    // ignore
  }
  return {
    passwordHash: null,
    biometricEnabled: false,
    webauthnCredId: null,
    biometricMode: null,
  };
}

export function saveVaultLockConfig(cfg: VaultLockConfig): void {
  try {
    if (!cfg.passwordHash && !cfg.biometricEnabled) {
      localStorage.removeItem(VAULT_LOCK_STORAGE_KEY);
    } else {
      localStorage.setItem(VAULT_LOCK_STORAGE_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore
  }
}

export function isVaultLockActive(cfg: VaultLockConfig): boolean {
  return Boolean(cfg.passwordHash || cfg.biometricEnabled);
}

/**
 * Hashes a vault password/PIN locally using SHA-256 (with deterministic fallback
 * on non-secure HTTP contexts where crypto.subtle may be unavailable).
 */
export async function hashVaultSecret(secret: string): Promise<string> {
  const salted = `hodory_vault_salt_v1::${secret.trim()}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(salted);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  // Fallback FNV-1a 64-bit-like hex hash
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function verifyVaultSecret(secret: string, expectedHash: string): Promise<boolean> {
  const actual = await hashVaultSecret(secret);
  return actual === expectedHash;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function randomBytes(len: number): Uint8Array {
  const arr = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
}

export interface BiometricAvailability {
  available: boolean;
  mode: 'native' | 'webauthn' | 'none';
}

export async function checkDeviceBiometricAvailable(): Promise<BiometricAvailability> {
  const nativePlugin = getNativeBiometricPlugin();
  if (nativePlugin) {
    try {
      const res = await nativePlugin.isAvailable();
      if (res?.isAvailable) {
        return { available: true, mode: 'native' };
      }
    } catch {
      // fall through to webauthn
    }
  }

  try {
    if (
      typeof window !== 'undefined' &&
      'PublicKeyCredential' in window &&
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (ok) {
        return { available: true, mode: 'webauthn' };
      }
    }
  } catch {
    // ignore
  }

  return { available: false, mode: 'none' };
}

export interface BiometricEnrollResult {
  ok: boolean;
  mode?: 'native' | 'webauthn';
  credId?: string | null;
  error?: string;
}

export async function enrollDeviceBiometric(): Promise<BiometricEnrollResult> {
  // 1. Native Android APK biometric prompt
  const nativePlugin = getNativeBiometricPlugin();
  if (nativePlugin) {
    try {
      const avail = await nativePlugin.isAvailable();
      if (!avail?.isAvailable) {
        return {
          ok: false,
          error: 'البصمة غير مفعّلة في إعدادات الهاتف. فعّل بصمة الشاشة في موبايلك أولاً.',
        };
      }
      await nativePlugin.verifyIdentity({
        title: 'تفعيل بصمة خزنة حضوري',
        subtitle: 'حماية صور ورق الشغل',
        description: 'ضع إصبعك على مستشعر البصمة لتفعيل القفل بالبصمة',
        reason: 'تفعيل بصمة الجهاز لحماية خزنة الصور',
        useFallback: true,
        maxAttempts: 3,
      });
      return { ok: true, mode: 'native', credId: null };
    } catch {
      return {
        ok: false,
        error: 'تم إلغاء التحقق بالبصمة أو لم يتم التعرف على البصمة.',
      };
    }
  }

  // 2. Web / Mobile PWA Platform Biometrics via WebAuthn
  if (
    typeof window === 'undefined' ||
    !('PublicKeyCredential' in window) ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function'
  ) {
    return {
      ok: false,
      error: 'المتصفح الحالي لا يدعم البصمة — استخدم كلمة السر لحماية الخزنة أو ثبّت تطبيق أندرويد.',
    };
  }

  try {
    const challenge = randomBytes(32);
    const userId = randomBytes(16);
    const hostname = window.location.hostname || 'localhost';

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge.buffer as ArrayBuffer,
        rp: {
          name: 'حضوري - خزنة الصور',
          id: hostname === '127.0.0.1' ? 'localhost' : hostname,
        },
        user: {
          id: userId.buffer as ArrayBuffer,
          name: 'hodory-vault-user',
          displayName: 'مستخدم حضوري',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { ok: false, error: 'تعذّر تسجيل بصمة الجهاز.' };
    }

    const credId = toBase64Url(new Uint8Array(credential.rawId));
    return { ok: true, mode: 'webauthn', credId };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'SecurityError' || name === 'NotSupportedError') {
      return {
        ok: false,
        error:
          'نافذة المعاينة تمنع البصمة هنا — افتح التطبيق مباشرة على موبايلك أو عبر الـ APK لتفعيل البصمة، وتقدر حالياً تستخدم كلمة السر لحماية الخزنة.',
      };
    }
    if (name === 'NotAllowedError') {
      return {
        ok: false,
        error:
          'تم إلغاء البصمة أو منعها من المتصفح. جرّب تاني على موبايلك مباشرة أو استخدم كلمة السر.',
      };
    }
    return {
      ok: false,
      error: 'تعذّر تفعيل بصمة الجهاز على هذا المتصفح — تقدر تستخدم كلمة السر لحماية الخزنة.',
    };
  }
}

export interface BiometricVerifyResult {
  ok: boolean;
  error?: string;
}

export async function verifyDeviceBiometric(
  config: VaultLockConfig
): Promise<BiometricVerifyResult> {
  // 1. Native Android APK biometric prompt
  const nativePlugin = getNativeBiometricPlugin();
  if (nativePlugin) {
    try {
      await nativePlugin.verifyIdentity({
        title: 'فتح خزنة صور حضوري',
        subtitle: 'التحقق ببصمة الجهاز',
        description: 'ضع إصبعك على مستشعر البصمة لفتح الخزنة',
        reason: 'فتح خزنة صور ورق الشغل المحمية',
        useFallback: true,
        maxAttempts: 3,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'لم يتم التحقق من البصمة — جرّب تاني أو افتح بكلمة السر.' };
    }
  }

  // 2. WebAuthn platform assertion
  if (
    typeof window === 'undefined' ||
    !('PublicKeyCredential' in window) ||
    !navigator.credentials ||
    typeof navigator.credentials.get !== 'function' ||
    !config.webauthnCredId
  ) {
    return {
      ok: false,
      error: 'البصمة غير متاحة في هذه الجلسة — افتح الخزنة بكلمة السر.',
    };
  }

  try {
    const challenge = randomBytes(32);
    const credBytes = fromBase64Url(config.webauthnCredId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge.buffer as ArrayBuffer,
        allowCredentials: [
          {
            id: credBytes.buffer as ArrayBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (!assertion) {
      return { ok: false, error: 'تعذّر التحقق بالبصمة.' };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'تم إلغاء البصمة أو فشل التحقق — جرّب تاني أو افتح بكلمة السر.',
    };
  }
}

/* ============================================================================
 * Offline Password & PIN Recovery (Security Question + Emergency Recovery Code)
 * Shared safely between App PIN Lock & Photo Vault Lock
 * ========================================================================== */

export interface RecoveryConfig {
  securityQuestion: string | null;
  securityAnswerHash: string | null;
  recoveryCodeHash: string | null;
  updatedAtIso?: string;
}

const RECOVERY_STORAGE_KEY = 'hodory_recovery_v1';

export const SECURITY_QUESTION_PRESETS: string[] = [
  'ما اسم أول مدرسة التحقت بها؟',
  'ما اسم مدينتك أو قريتك؟',
  'ما اسم أقرب صديق ليك في الشغل؟',
  'ما اسم أول شركة أو مكان اشتغلت فيه؟',
  'ما اسم شخصك المفضل في العائلة؟',
];

export function loadRecoveryConfig(): RecoveryConfig {
  try {
    const raw = localStorage.getItem(RECOVERY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RecoveryConfig>;
      return {
        securityQuestion:
          typeof parsed.securityQuestion === 'string' && parsed.securityQuestion.trim()
            ? parsed.securityQuestion.trim()
            : null,
        securityAnswerHash:
          typeof parsed.securityAnswerHash === 'string' ? parsed.securityAnswerHash : null,
        recoveryCodeHash:
          typeof parsed.recoveryCodeHash === 'string' ? parsed.recoveryCodeHash : null,
        updatedAtIso:
          typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : undefined,
      };
    }
  } catch {
    // ignore
  }
  return {
    securityQuestion: null,
    securityAnswerHash: null,
    recoveryCodeHash: null,
  };
}

export function saveRecoveryConfig(cfg: RecoveryConfig): void {
  try {
    if (!cfg.securityAnswerHash && !cfg.recoveryCodeHash) {
      localStorage.removeItem(RECOVERY_STORAGE_KEY);
    } else {
      localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore
  }
}

export function hasAnyRecoveryMethod(cfg: RecoveryConfig): boolean {
  return Boolean((cfg.securityQuestion && cfg.securityAnswerHash) || cfg.recoveryCodeHash);
}

/**
 * Normalizes Arabic & Latin text so minor spelling differences (أ/إ/آ -> ا, ة -> ه, ى -> ي, tashkeel)
 * never prevent the user from recovering their own password.
 */
export function normalizeSecurityAnswer(raw: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let s = raw.trim().toLowerCase();
  for (let i = 0; i < 10; i++) {
    s = s.replace(new RegExp(arabicDigits[i], 'g'), String(i));
  }
  return s
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export function normalizeRecoveryCode(raw: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let s = raw.trim().toUpperCase();
  for (let i = 0; i < 10; i++) {
    s = s.replace(new RegExp(arabicDigits[i], 'g'), String(i));
  }
  return s.replace(/[\s-]+/g, '');
}

export function generatePlainRecoveryCode(): string {
  const bytes = randomBytes(8);
  const digits = Array.from(bytes, (b) => String(b % 10)).join('');
  return `HDR-${digits.slice(0, 4)}-${digits.slice(4, 8)}`;
}

export async function saveSecurityQuestionAnswer(
  question: string,
  answer: string
): Promise<RecoveryConfig> {
  const current = loadRecoveryConfig();
  const normalized = normalizeSecurityAnswer(answer);
  const answerHash = await hashVaultSecret(`secq::${normalized}`);
  const next: RecoveryConfig = {
    ...current,
    securityQuestion: question.trim(),
    securityAnswerHash: answerHash,
    updatedAtIso: new Date().toISOString().slice(0, 10),
  };
  saveRecoveryConfig(next);
  return next;
}

export async function verifySecurityAnswer(
  answer: string,
  cfg: RecoveryConfig
): Promise<boolean> {
  if (!cfg.securityAnswerHash) return false;
  const normalized = normalizeSecurityAnswer(answer);
  if (!normalized) return false;
  return verifyVaultSecret(`secq::${normalized}`, cfg.securityAnswerHash);
}

export async function generateAndSaveRecoveryCode(): Promise<{
  code: string;
  config: RecoveryConfig;
}> {
  const current = loadRecoveryConfig();
  const code = generatePlainRecoveryCode();
  const normalized = normalizeRecoveryCode(code);
  const codeHash = await hashVaultSecret(`rcode::${normalized}`);
  const next: RecoveryConfig = {
    ...current,
    recoveryCodeHash: codeHash,
    updatedAtIso: new Date().toISOString().slice(0, 10),
  };
  saveRecoveryConfig(next);
  return { code, config: next };
}

/**
 * Ensures an Emergency Recovery Code exists when setting a PIN or Vault Password.
 * Returns the newly generated plain code ONCE if it didn't exist before (so UI can show & copy it).
 */
export async function ensureRecoveryCodeExists(): Promise<string | null> {
  const current = loadRecoveryConfig();
  if (current.recoveryCodeHash) return null;
  const { code } = await generateAndSaveRecoveryCode();
  return code;
}

export async function verifyRecoveryCode(
  inputCode: string,
  cfg: RecoveryConfig
): Promise<boolean> {
  if (!cfg.recoveryCodeHash) return false;
  const normalized = normalizeRecoveryCode(inputCode);
  if (!normalized) return false;
  return verifyVaultSecret(`rcode::${normalized}`, cfg.recoveryCodeHash);
}

