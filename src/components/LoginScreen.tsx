import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import {
  APP_VERSION,
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  OWNER_EMAIL,
  OutputLang,
  ResearcherAccount,
  ThemeMode,
} from '../types/research';
import {
  defaultPermissionsForRole,
  generateSaltHex,
  hashPasswordLocal,
} from '../utils/securityVault';
import { AVATAR_COLOR_PRESETS, UserAvatar } from './UserAvatar';

interface LoginScreenProps {
  accounts: ResearcherAccount[];
  uiLang: OutputLang;
  theme: ThemeMode;
  onChangeLang: (lang: OutputLang) => void;
  onToggleTheme: () => void;
  onLoginSuccess: (account: ResearcherAccount, remember: boolean, rawPassword?: string) => void;
  onRegisterAccount: (account: ResearcherAccount, remember: boolean, rawPassword?: string) => void;
  onQuickGuestLogin: () => void;
  onLogSecurity?: (action: string, status: 'allowed' | 'blocked', target?: string) => void;
}

async function legacyHashV1(raw: string): Promise<string> {
  const salted = `amjad_statlab_salt_v1::${raw}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(salted);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback
  }
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="16" width="5" height="11" rx="1.5" fill="currentColor" fillOpacity="0.65" />
    <rect x="13.5" y="10" width="5" height="17" rx="1.5" fill="currentColor" fillOpacity="0.88" />
    <rect x="23" y="5" width="5" height="22" rx="1.5" fill="currentColor" />
    <path
      d="M5 12.5C9.5 11.5 12.5 6.5 16 6.5C19.5 6.5 22 4.5 26.5 3"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  accounts,
  uiLang,
  theme,
  onChangeLang,
  onToggleTheme,
  onLoginSuccess,
  onRegisterAccount,
  onQuickGuestLogin,
  onLogSecurity,
}) => {
  const isAR = uiLang === 'AR';
  const isDark = theme === 'dark';
  const hasOwner = accounts.some((a) => a.role === 'owner');

  const [mode, setMode] = useState<'signin' | 'signup' | 'claim_owner'>(
    !hasOwner ? 'claim_owner' : 'signin'
  );
  const [fullName, setFullName] = useState(!hasOwner ? 'Mohammed Al-Faed' : '');
  const [email, setEmail] = useState(!hasOwner ? OWNER_EMAIL : '');
  const [institution, setInstitution] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>('cobalt');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const identifier = email.trim().toLowerCase();
    if (!identifier || !password) {
      setErrorMsg(
        isAR
          ? 'يرجى إدخال البريد الإلكتروني أو اسم المستخدم وكلمة المرور.'
          : 'Please enter your email or username and password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const matched = accounts.find(
        (acc) =>
          acc.email.toLowerCase() === identifier || acc.fullName.toLowerCase() === identifier
      );
      if (!matched) {
        onLogSecurity?.('Failed Sign In (Unknown Account)', 'blocked', identifier);
        setErrorMsg(
          isAR
            ? 'بيانات الدخول غير صحيحة. يمكنك إنشاء حساب باحث جديد أو استخدام الدخول المحدود.'
            : 'Invalid credentials. Create a researcher account or use Limited Guest Preview.'
        );
        return;
      }

      if (matched.status === 'suspended') {
        onLogSecurity?.('Blocked Suspended Account Login', 'blocked', matched.email);
        setErrorMsg(
          isAR
            ? 'هذا الحساب موقوف حالياً من قبل مدير البرنامج.'
            : 'This account has been suspended by the Program Manager.'
        );
        return;
      }

      const expectedHash = matched.salt
        ? await hashPasswordLocal(password, matched.salt)
        : await legacyHashV1(password);

      if (matched.passwordHash !== expectedHash) {
        onLogSecurity?.('Failed Sign In (Wrong Password)', 'blocked', matched.email);
        setErrorMsg(
          isAR ? 'كلمة المرور غير صحيحة.' : 'Incorrect password. Please try again.'
        );
        return;
      }

      onLoginSuccess(
        { ...matched, lastLoginAt: new Date().toISOString() },
        remember,
        password
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (hasOwner) {
      setMode('signin');
      return;
    }
    const cleanName = fullName.trim() || 'Mohammed Al-Faed';
    const cleanEmail = email.trim().toLowerCase() || OWNER_EMAIL;
    if (password.length < 6) {
      setErrorMsg(
        isAR
          ? 'اختر كلمة مرور قوية للمالك (6 أحرف على الأقل) لحماية الخزنة المشفرة.'
          : 'Choose a strong Owner password (at least 6 characters) to protect your encrypted vault.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(isAR ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const salt = generateSaltHex(16);
      const passwordHash = await hashPasswordLocal(password, salt);
      const now = new Date().toISOString();
      const ownerAcc: ResearcherAccount = {
        id: `owner_${Date.now()}`,
        fullName: cleanName,
        email: cleanEmail,
        institution: institution.trim() || 'Alfaed Academic Research',
        specialty: specialty.trim() || 'Biostatistics & Research',
        role: 'owner',
        status: 'active',
        avatarColor,
        permissions: defaultPermissionsForRole('owner'),
        passwordHash,
        salt,
        createdAt: now,
        lastLoginAt: now,
      };
      onRegisterAccount(ownerAcc, remember, password);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail || password.length < 6) {
      setErrorMsg(
        isAR
          ? 'أدخل الاسم الكامل، البريد/اسم المستخدم، وكلمة مرور من 6 أحرف على الأقل.'
          : 'Provide your full name, email/username, and a password of at least 6 characters.'
      );
      return;
    }
    if (cleanEmail === OWNER_EMAIL.toLowerCase()) {
      setErrorMsg(
        isAR
          ? 'هذا البريد محجوز لحساب المالك فقط.'
          : 'This email is reserved exclusively for the Program Owner.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(isAR ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }
    if (accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
      setErrorMsg(
        isAR
          ? 'هذا البريد الإلكتروني أو اسم المستخدم مسجل بالفعل.'
          : 'An account with this email or username already exists.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const salt = generateSaltHex(16);
      const passwordHash = await hashPasswordLocal(password, salt);
      const now = new Date().toISOString();
      const newAcc: ResearcherAccount = {
        id: `res_${Date.now()}`,
        fullName: cleanName,
        email: cleanEmail,
        institution: institution.trim() || undefined,
        specialty: specialty.trim() || undefined,
        role: 'researcher',
        status: 'active',
        avatarColor,
        permissions: defaultPermissionsForRole('researcher'),
        passwordHash,
        salt,
        createdAt: now,
        lastLoginAt: now,
      };
      onRegisterAccount(newAcc, remember);
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-blue-500';

  return (
    <div
      dir={isAR ? 'rtl' : 'ltr'}
      className={`min-h-screen w-full bg-[#f8fafc] text-slate-900 dark:bg-[#0b1120] dark:text-slate-100 ${
        isAR ? 'font-ar' : ''
      }`}
    >
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs dark:bg-blue-600">
              <BrandMark className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {isAR ? `${BRAND_NAME_AR} · ${BRAND_NAME_EN}` : BRAND_NAME_EN}
              </div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                v{APP_VERSION} · Local & Android Edition
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isAR ? 'تبديل المظهر' : 'Toggle theme'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => onChangeLang('EN')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  uiLang === 'EN'
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('AR')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  uiLang === 'AR'
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                العربية
              </button>
            </div>
          </div>
        </div>

        {/* Main Split Container */}
        <div className="my-8 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Brand & Capabilities Column */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 dark:border-slate-800 dark:bg-[#111827] lg:col-span-6 lg:p-9">
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
                  {isAR
                    ? 'منصة التحليل الإحصائي للأبحاث الأكاديمية والطبية'
                    : 'ACADEMIC & MEDICAL STATISTICAL WORKBENCH'}
                </div>
                <h1 className="text-2xl font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
                  {isAR ? `مرحباً بك في ${BRAND_NAME_AR}` : `Welcome to ${BRAND_NAME_EN}`}
                </h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {isAR
                    ? 'بيئة عمل إحصائية تفاعلية وآمنة تعمل محلياً على الكمبيوتر والأندرويد؛ مع لوحة قيادة تفاعلية، إدارة مستخدمين، خزنة مشفرة لروابط المالك، وفصل لغة الواجهة عن لغة المخرجات.'
                    : 'An interactive, local-first statistical research workbench with an executive dashboard, role-based user control, encrypted Owner links vault, independent UI/output languages, and Android installability.'}
                </p>
              </div>

              <div className="divide-y divide-slate-100 border-y border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                <div className="flex items-start gap-3 py-3.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isAR
                        ? 'حماية صارمة للروابط الخاصة بالمستخدم المالك'
                        : 'AES-GCM Encrypted Owner Private Vault'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isAR
                        ? 'تُشفّر روابط Apps Script والحساب الشخصي محلياً ولا يمكن لأي مستخدم أو مدير آخر الوصول إليها.'
                        : 'Personal account endpoints stay encrypted with your Owner password and isolated from all other users.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 py-3.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isAR
                        ? 'فصل لغة البرنامج عن لغة المخرجات'
                        : 'Independent UI & Statistical Output Languages'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isAR
                        ? 'شغّل الواجهة بالعربية بينما تُنتج تقارير APA وأوامر SPSS بالإنجليزية أو العكس.'
                        : 'Navigate the interface in Arabic or English independently from your APA/SPSS report language.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 py-3.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isAR
                        ? 'دعم أندرويد وسطح المكتب بدون إنترنت'
                        : 'Offline-Ready Desktop & Android App (PWA / APK)'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isAR
                        ? 'يعمل كتطبيق مستقل على Windows وأجهزة Android مع تحديثات GitHub Releases.'
                        : 'Installable directly on Android devices and configured for Capacitor APK and Windows Electron builds.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{isAR ? 'إعداد وتطوير: محمد الفائد' : 'Developed by Mohammed Al-Faed'}</span>
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {isAR ? 'البرنامج للاستخدام الشخصي فقط' : 'For Personal Academic Use Only'}
              </span>
            </div>
          </div>

          {/* Auth Card Column */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 dark:border-slate-800 dark:bg-[#111827] lg:col-span-6 lg:p-9">
            <div>
              {/* Mode Switcher */}
              <div
                className={`grid rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950 ${
                  !hasOwner ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {!hasOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('claim_owner');
                      setFullName('Mohammed Al-Faed');
                      setEmail(OWNER_EMAIL);
                      setErrorMsg('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'claim_owner'
                        ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {isAR ? 'تفعيل المالك' : 'Claim Owner'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {isAR ? 'تسجيل الدخول' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFullName('');
                    setEmail('');
                    setErrorMsg('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {isAR ? 'باحث جديد' : 'New Researcher'}
                </button>
              </div>

              {errorMsg && (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              {mode === 'claim_owner' && !hasOwner ? (
                <form onSubmit={handleClaimOwner} className="mt-5 space-y-3.5">
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-950/30 dark:text-blue-200">
                    {isAR
                      ? 'التشغيل الأول: أنشئ كلمة مرور المالك لحسابك الشخصي لتفعيل مدير البرنامج والخزنة المشفرة لروابطك الخاصة.'
                      : 'First-Run Setup: Create your Owner password to unlock Program Management and your AES-GCM Encrypted Private Links Vault.'}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'اسم المالك' : 'Owner Full Name'}
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'البريد الإلكتروني للمالك' : 'Owner Email'}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'كلمة مرور المالك *' : 'Owner Password *'}
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'تأكيد كلمة المرور *' : 'Confirm Password *'}
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Crown className="h-4 w-4" />
                    <span>{isAR ? 'تفعيل حساب المالك والدخول' : 'Activate Owner Account'}</span>
                  </button>
                </form>
              ) : mode === 'signin' ? (
                <form onSubmit={handleSignIn} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'البريد الإلكتروني أو اسم المستخدم' : 'Email or Username'}
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={isAR ? 'name@university.edu' : 'researcher@university.edu'}
                        className={`${inputCls} ps-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'كلمة المرور' : 'Password'}
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${inputCls} ps-9 pe-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={isAR ? 'إظهار كلمة المرور' : 'Toggle password visibility'}
                        className="absolute end-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-700"
                    />
                    <span>
                      {isAR
                        ? 'إبقاء الجلسة نشطة على هذا الجهاز'
                        : 'Keep session active on this device'}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                  >
                    <span>{isAR ? 'دخول إلى مساحة العمل' : 'Enter Statistical Workspace'}</span>
                    <ArrowRight className={`h-4 w-4 ${isAR ? 'rotate-180' : ''}`} />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignUp} className="mt-5 space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'الاسم الكامل للباحث *' : 'Researcher Full Name *'}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={isAR ? 'د. خالد العتيبي' : 'Dr. Researcher Name'}
                        className={`${inputCls} ps-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'البريد الإلكتروني أو اسم المستخدم *' : 'Email or Username *'}
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="researcher@example.com"
                        className={`${inputCls} ps-9`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'الجامعة / المركز' : 'Institution'}
                      </label>
                      <div className="relative">
                        <Building2 className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={institution}
                          onChange={(e) => setInstitution(e.target.value)}
                          placeholder={isAR ? 'كلية الطب / البحث العلمي' : 'Medical / Research Center'}
                          className={`${inputCls} ps-9`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'التخصص' : 'Specialty'}
                      </label>
                      <input
                        type="text"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder={isAR ? 'الإحصاء الحيوي' : 'Biostatistics'}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'كلمة المرور (6+) *' : 'Password (6+) *'}
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isAR ? 'تأكيد كلمة المرور *' : 'Confirm Password *'}
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isAR ? 'لون الشارة الشخصية' : 'Profile Badge Color'}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {AVATAR_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAvatarColor(preset.id)}
                          title={preset.label}
                          className={`h-6 w-6 rounded-full ${preset.bg} transition-transform cursor-pointer ${
                            avatarColor === preset.id
                              ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#111827]'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>{isAR ? 'إنشاء حساب باحث والدخول' : 'Create Researcher Account'}</span>
                  </button>
                </form>
              )}
            </div>

            {/* Saved Local Profiles & Limited Guest Preview */}
            <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
              {accounts.length > 0 && (
                <div className="mb-3">
                  <div className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {isAR ? 'الحسابات المحفوظة على هذا الجهاز' : 'Saved Profiles on This Device'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setMode('signin');
                          setEmail(acc.email);
                          setErrorMsg('');
                        }}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/40 cursor-pointer"
                      >
                        <UserAvatar
                          name={acc.fullName}
                          avatar={acc.avatar}
                          avatarColor={acc.avatarColor}
                          role={acc.role}
                          size="xs"
                          showOwnerBadge
                        />
                        <span>{acc.fullName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onQuickGuestLogin}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span>
                  {isAR
                    ? 'معاينة سريعة للباحث (وضع محدود بدون روابط المالك أو الإدارة)'
                    : 'Quick Guest Preview (Local Stats Only — No Admin/Private Vault)'}
                </span>
                <ArrowRight className={`h-3.5 w-3.5 text-blue-600 dark:text-blue-400 ${isAR ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Minimal Footer */}
        <div className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          {BRAND_NAME_EN} · Statistical Analysis Edition · Local Offline Workspace
        </div>
      </div>
    </div>
  );
};
