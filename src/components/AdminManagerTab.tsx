import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  OWNER_EMAIL,
  OutputLang,
  OwnerVaultPayload,
  PrivateOwnerLink,
  ResearcherAccount,
  SecurityAuditEntry,
  UserPermissions,
  UserRole,
} from '../types/research';
import {
  defaultPermissionsForRole,
  generateSaltHex,
  hashPasswordLocal,
  hasEncryptedOwnerVault,
  isSafeHttpUrl,
} from '../utils/securityVault';
import { UserAvatar } from './UserAvatar';

interface AdminManagerTabProps {
  uiLang: OutputLang;
  currentAccount: ResearcherAccount | null;
  currentUserRole: UserRole;
  currentPermissions: UserPermissions;
  accounts: ResearcherAccount[];
  securityLogs: SecurityAuditEntry[];
  ownerVault: OwnerVaultPayload | null;
  ownerVaultUnlocked: boolean;
  onCreateUser: (account: ResearcherAccount) => void;
  onUpdateUser: (id: string, patch: Partial<ResearcherAccount>) => void;
  onDeleteUser: (id: string) => void;
  onUnlockOwnerVault: (passcode: string) => Promise<boolean>;
  onLockOwnerVault: () => void;
  onSaveOwnerVault: (payload: OwnerVaultPayload, passcodeForReencrypt?: string) => Promise<boolean>;
  onClearSecurityLogs: () => void;
  onLogSecurity: (action: string, status: 'allowed' | 'blocked', target?: string) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const AdminManagerTab: React.FC<AdminManagerTabProps> = ({
  uiLang,
  currentAccount,
  currentUserRole,
  currentPermissions,
  accounts,
  securityLogs,
  ownerVault,
  ownerVaultUnlocked,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onUnlockOwnerVault,
  onLockOwnerVault,
  onSaveOwnerVault,
  onClearSecurityLogs,
  onLogSecurity,
  onNotify,
}) => {
  const isAR = uiLang === 'AR';
  const [section, setSection] = useState<'users' | 'vault' | 'audit'>('users');
  const [search, setSearch] = useState('');
  const [showAddUser, setShowAddUser] = useState(false);

  // Add user state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newInstitution, setNewInstitution] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'researcher' | 'viewer'>('researcher');
  const [newPassword, setNewPassword] = useState('');
  const [newPerms, setNewPerms] = useState<UserPermissions>(defaultPermissionsForRole('researcher'));

  // Password reset inline target
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  // Owner vault state
  const [vaultPasscode, setVaultPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [vaultAppsUrl, setVaultAppsUrl] = useState(ownerVault?.appsScriptProjectUrl || '');
  const [vaultWebhookUrl, setVaultWebhookUrl] = useState(ownerVault?.webhookUrl || '');
  const [vaultLinks, setVaultLinks] = useState<PrivateOwnerLink[]>(ownerVault?.privateLinks || []);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkCategory, setLinkCategory] = useState<PrivateOwnerLink['category']>('AppsScript');
  const [auditFilter, setAuditFilter] = useState<'all' | 'blocked'>('all');

  const isTrueOwner = currentUserRole === 'owner' && currentPermissions.canAccessPrivateLinks;
  const canManage = currentPermissions.canManageUsers || currentUserRole === 'owner';

  React.useEffect(() => {
    if (ownerVault) {
      setVaultAppsUrl(ownerVault.appsScriptProjectUrl || '');
      setVaultWebhookUrl(ownerVault.webhookUrl || '');
      setVaultLinks(ownerVault.privateLinks || []);
    }
  }, [ownerVault]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.institution || '').toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q)
    );
  }, [accounts, search]);

  const filteredLogs = useMemo(
    () =>
      auditFilter === 'blocked'
        ? securityLogs.filter((l) => l.status === 'blocked')
        : securityLogs,
    [securityLogs, auditFilter]
  );

  if (!canManage) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-rose-50/70 p-8 text-center dark:border-rose-500/30 dark:bg-rose-950/20">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600 dark:text-rose-400" />
        <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-slate-100">
          {isAR ? 'الوصول مرفوض — صلاحية إدارة غير متوفرة' : 'Access Denied — Admin Permission Required'}
        </h2>
        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
          {isAR
            ? 'حسابك الحالي لا يملك صلاحية إدارة المستخدمين أو إعدادات البرنامج.'
            : 'Your active account does not have permission to manage users or program controls.'}
        </p>
      </div>
    );
  }

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail || newPassword.length < 6) {
      onNotify(
        isAR
          ? 'أدخل الاسم، البريد/اسم المستخدم، وكلمة مرور لا تقل عن 6 أحرف.'
          : 'Enter name, email/username, and a password of at least 6 characters.',
        'warning'
      );
      return;
    }
    if (accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
      onNotify(
        isAR ? 'البريد الإلكتروني مسجل مسبقاً.' : 'Email/username already exists.',
        'error'
      );
      return;
    }
    const salt = generateSaltHex(12);
    const passwordHash = await hashPasswordLocal(newPassword, salt);
    const now = new Date().toISOString();
    const created: ResearcherAccount = {
      id: `usr_${Date.now()}`,
      fullName: cleanName,
      email: cleanEmail,
      institution: newInstitution.trim() || undefined,
      role: newRole,
      status: 'active',
      permissions: { ...newPerms, canAccessPrivateLinks: false },
      passwordHash,
      salt,
      createdAt: now,
      lastLoginAt: now,
    };
    onCreateUser(created);
    setNewName('');
    setNewEmail('');
    setNewInstitution('');
    setNewPassword('');
    setShowAddUser(false);
  };

  const handleResetPasswordSubmit = async (acc: ResearcherAccount) => {
    if (acc.role === 'owner' && currentUserRole !== 'owner') {
      onLogSecurity('Attempted Owner Password Reset', 'blocked', acc.email);
      onNotify(
        isAR ? 'غير مصرح بتعديل كلمة مرور المالك.' : 'Unauthorized to reset Owner password.',
        'error'
      );
      return;
    }
    if (resetPassValue.length < 6) {
      onNotify(
        isAR ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' : 'Password must be at least 6 characters.',
        'warning'
      );
      return;
    }
    const salt = generateSaltHex(12);
    const passwordHash = await hashPasswordLocal(resetPassValue, salt);
    onUpdateUser(acc.id, { salt, passwordHash });
    onLogSecurity('Reset User Password', 'allowed', acc.email);
    setResetTargetId(null);
    setResetPassValue('');
    onNotify(
      isAR ? `تم تحديث كلمة مرور ${acc.fullName}.` : `Updated password for ${acc.fullName}.`,
      'success'
    );
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isTrueOwner) {
      onLogSecurity('Attempted Owner Vault Access', 'blocked', currentAccount?.email || 'non-owner');
      onNotify(
        isAR ? 'وصول محظور: الخزنة خاصة بالمالك فقط.' : 'Blocked: Vault is restricted to Owner only.',
        'error'
      );
      return;
    }
    if (!vaultPasscode) return;
    setUnlocking(true);
    try {
      const ok = await onUnlockOwnerVault(vaultPasscode);
      if (ok) {
        setVaultPasscode('');
      } else {
        onNotify(
          isAR ? 'رمز المالك غير صحيح.' : 'Invalid owner passcode.',
          'error'
        );
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleAddPrivateLink = () => {
    const lbl = linkLabel.trim();
    const url = linkUrl.trim();
    if (!lbl || !isSafeHttpUrl(url)) {
      onNotify(
        isAR ? 'أدخل تسمية ورابط HTTPS/HTTP صالح.' : 'Provide a label and a valid https:// or http:// URL.',
        'warning'
      );
      return;
    }
    const item: PrivateOwnerLink = {
      id: `lnk_${Date.now()}`,
      label: lbl,
      url,
      category: linkCategory,
      addedAt: new Date().toISOString(),
    };
    setVaultLinks((prev) => [item, ...prev]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isTrueOwner) return;
    if (vaultAppsUrl.trim() && !isSafeHttpUrl(vaultAppsUrl)) {
      onNotify(
        isAR ? 'رابط Apps Script غير صالح (يجب أن يبدأ بـ https://).' : 'Invalid Apps Script URL.',
        'warning'
      );
      return;
    }
    if (vaultWebhookUrl.trim() && !isSafeHttpUrl(vaultWebhookUrl)) {
      onNotify(
        isAR ? 'رابط Webhook غير صالح (يجب أن يبدأ بـ https://).' : 'Invalid Webhook URL.',
        'warning'
      );
      return;
    }
    const payload: OwnerVaultPayload = {
      appsScriptProjectUrl: vaultAppsUrl.trim(),
      webhookUrl: vaultWebhookUrl.trim(),
      privateLinks: vaultLinks,
    };
    const ok = await onSaveOwnerVault(payload, vaultPasscode || undefined);
    if (ok) {
      onNotify(
        isAR ? 'تم تشفير وحفظ روابط المالك الخاصة بأمان.' : 'Owner private links encrypted and saved.',
        'success'
      );
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

  const statsSummary = {
    total: accounts.length,
    active: accounts.filter((a) => a.status !== 'suspended').length,
    suspended: accounts.filter((a) => a.status === 'suspended').length,
    admins: accounts.filter((a) => a.role === 'owner' || a.role === 'admin').length,
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAR ? 'مدير البرنامج وإدارة المستخدمين والأمان' : 'Program Manager, User Control & Vault'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isAR
                ? 'التحكم الكامل بحسابات الباحثين وصلاحيات التعديل والتصدير، مع خزنة مشفرة خاصة بروابط المالك.'
                : 'Role-based user administration, granular permissions, security audit log, and Owner-only encrypted links vault.'}
            </p>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#111827]">
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              section === 'users'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {isAR ? 'المستخدمون والصلاحيات' : 'Users & Roles'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isTrueOwner) {
                onLogSecurity('Opened Owner Private Vault Tab', 'blocked', currentAccount?.email);
              }
              setSection('vault');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              section === 'vault'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            {isAR ? 'خزنة روابط المالك' : 'Owner Private Vault'}
          </button>
          <button
            type="button"
            onClick={() => setSection('audit')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              section === 'audit'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {isAR ? 'سجل الأمان' : 'Security Audit'}
          </button>
        </div>
      </div>

      {/* SECTION 1: USERS & ROLES */}
      {section === 'users' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAR ? 'إجمالي الحسابات' : 'Total Accounts'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {statsSummary.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAR ? 'نشط' : 'Active'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {statsSummary.active}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAR ? 'موقوف' : 'Suspended'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {statsSummary.suspended}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAR ? 'المالك والمديرون' : 'Owner & Admins'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {statsSummary.admins}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isAR ? 'بحث بالاسم أو البريد أو الدور...' : 'Search by name, email, or role...'}
                  className={`${inputCls} ps-8`}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAddUser((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {isAR ? 'إضافة مستخدم جديد' : 'Add User Account'}
              </button>
            </div>

            {showAddUser && (
              <form
                onSubmit={handleCreateUserSubmit}
                className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-blue-950/20"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {isAR ? 'إنشاء حساب باحث / مدير جديد' : 'Create Researcher or Admin Account'}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={isAR ? 'الاسم الكامل *' : 'Full Name *'}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={isAR ? 'البريد الإلكتروني *' : 'Email / Username *'}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={newInstitution}
                    onChange={(e) => setNewInstitution(e.target.value)}
                    placeholder={isAR ? 'الجامعة / الجهة' : 'Institution (Optional)'}
                    className={inputCls}
                  />
                  <select
                    value={newRole}
                    onChange={(e) => {
                      const r = e.target.value as 'admin' | 'researcher' | 'viewer';
                      setNewRole(r);
                      setNewPerms(defaultPermissionsForRole(r));
                    }}
                    className={inputCls}
                  >
                    <option value="researcher">{isAR ? 'باحث (Researcher)' : 'Researcher'}</option>
                    <option value="viewer">{isAR ? 'مشاهد فقط (Viewer)' : 'Viewer (Read-Only)'}</option>
                    <option value="admin">{isAR ? 'مدير (Admin — دون روابط المالك)' : 'Admin (No Owner Links)'}</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={isAR ? 'كلمة المرور (6 أحرف فأكثر) *' : 'Password (min 6 chars) *'}
                    className={inputCls}
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.canEditData}
                        onChange={(e) => setNewPerms((p) => ({ ...p, canEditData: e.target.checked }))}
                      />
                      <span>{isAR ? 'تعديل البيانات' : 'Edit Data'}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.canRunAnalysis}
                        onChange={(e) => setNewPerms((p) => ({ ...p, canRunAnalysis: e.target.checked }))}
                      />
                      <span>{isAR ? 'التحليل' : 'Run Analysis'}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.canExportData}
                        onChange={(e) => setNewPerms((p) => ({ ...p, canExportData: e.target.checked }))}
                      />
                      <span>{isAR ? 'التصدير' : 'Export'}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.canManageUsers}
                        onChange={(e) => setNewPerms((p) => ({ ...p, canManageUsers: e.target.checked }))}
                      />
                      <span>{isAR ? 'إدارة المستخدمين' : 'Manage Users'}</span>
                    </label>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    {isAR ? 'حفظ الحساب' : 'Create User'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                  >
                    {isAR ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-start text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold dark:border-slate-800">
                      {isAR ? 'المستخدم' : 'User'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold dark:border-slate-800">
                      {isAR ? 'الدور' : 'Role'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold dark:border-slate-800">
                      {isAR ? 'الحالة' : 'Status'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-start font-semibold dark:border-slate-800">
                      {isAR ? 'الصلاحيات' : 'Permissions'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5 text-end font-semibold dark:border-slate-800">
                      {isAR ? 'إجراءات' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {!filteredAccounts.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                        {isAR ? 'لا توجد حسابات مطابقة.' : 'No matching accounts found.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc) => {
                      const isOwnerRow = acc.role === 'owner';
                      const lockedRow = isOwnerRow && currentUserRole !== 'owner';
                      return (
                        <React.Fragment key={acc.id}>
                          <tr className="border-b border-slate-100 hover:bg-slate-50/70 dark:border-slate-800/80 dark:hover:bg-slate-900/50">
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <UserAvatar
                                  name={acc.fullName}
                                  avatar={acc.avatar}
                                  avatarColor={acc.avatarColor}
                                  role={acc.role}
                                  size="sm"
                                  showOwnerBadge
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                    {acc.fullName}
                                  </div>
                                  <div dir="ltr" className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    {acc.email}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-2.5">
                              {isOwnerRow ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                                  OWNER
                                </span>
                              ) : (
                                <select
                                  disabled={lockedRow}
                                  value={acc.role}
                                  onChange={(e) => {
                                    const r = e.target.value as 'admin' | 'researcher' | 'viewer';
                                    onUpdateUser(acc.id, {
                                      role: r,
                                      permissions: {
                                        ...defaultPermissionsForRole(r),
                                        canAccessPrivateLinks: false,
                                      },
                                    });
                                  }}
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <option value="admin">admin</option>
                                  <option value="researcher">researcher</option>
                                  <option value="viewer">viewer</option>
                                </select>
                              )}
                            </td>

                            <td className="px-3 py-2.5">
                              {isOwnerRow ? (
                                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  {isAR ? 'نشط دائماً' : 'Always Active'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={lockedRow}
                                  onClick={() =>
                                    onUpdateUser(acc.id, {
                                      status: acc.status === 'suspended' ? 'active' : 'suspended',
                                    })
                                  }
                                  className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                    acc.status === 'suspended'
                                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  }`}
                                >
                                  {acc.status === 'suspended'
                                    ? isAR
                                      ? 'موقوف'
                                      : 'Suspended'
                                    : isAR
                                      ? 'نشط'
                                      : 'Active'}
                                </button>
                              )}
                            </td>

                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-2 text-[11px]">
                                {(
                                  [
                                    ['canEditData', isAR ? 'تعديل' : 'Edit'],
                                    ['canRunAnalysis', isAR ? 'تحليل' : 'Analyze'],
                                    ['canExportData', isAR ? 'تصدير' : 'Export'],
                                    ['canManageUsers', isAR ? 'إدارة' : 'Admin'],
                                  ] as const
                                ).map(([key, label]) => (
                                  <label key={key} className="inline-flex items-center gap-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      disabled={isOwnerRow || lockedRow}
                                      checked={Boolean(acc.permissions?.[key])}
                                      onChange={(e) =>
                                        onUpdateUser(acc.id, {
                                          permissions: {
                                            ...acc.permissions,
                                            [key]: e.target.checked,
                                            canAccessPrivateLinks: isOwnerRow,
                                          },
                                        })
                                      }
                                    />
                                    <span>{label}</span>
                                  </label>
                                ))}
                              </div>
                            </td>

                            <td className="px-3 py-2.5 text-end">
                              <div className="inline-flex items-center gap-1.5">
                                {!lockedRow && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResetTargetId((cur) => (cur === acc.id ? null : acc.id))
                                    }
                                    title={isAR ? 'تغيير كلمة المرور' : 'Reset Password'}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                                  >
                                    <KeyRound className="h-3 w-3" />
                                  </button>
                                )}
                                {!isOwnerRow && acc.id !== currentAccount?.id && !lockedRow && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteUser(acc.id)}
                                    title={isAR ? 'حذف المستخدم' : 'Delete User'}
                                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {resetTargetId === acc.id && (
                            <tr className="bg-slate-50 dark:bg-slate-900/70">
                              <td colSpan={5} className="px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="password"
                                    value={resetPassValue}
                                    onChange={(e) => setResetPassValue(e.target.value)}
                                    placeholder={
                                      isAR ? 'كلمة المرور الجديدة (6 أحرف فأكثر)' : 'New password (min 6 chars)'
                                    }
                                    className="w-60 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleResetPasswordSubmit(acc)}
                                    className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                                  >
                                    {isAR ? 'تحديث كلمة المرور' : 'Update Password'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTargetId(null);
                                      setResetPassValue('');
                                    }}
                                    className="text-xs text-slate-500 hover:underline cursor-pointer"
                                  >
                                    {isAR ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: OWNER-ONLY PRIVATE LINKS VAULT */}
      {section === 'vault' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          {!isTrueOwner ? (
            <div className="mx-auto max-w-lg py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                {isAR ? 'خزنة خاصة بالمالك فقط (محظور)' : 'Owner-Only Encrypted Vault (Restricted)'}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isAR
                  ? `الروابط الشخصية المتصلة بحساب المالك (${OWNER_EMAIL}) مشفرة بـ AES-GCM ولا يمكن لأي مستخدم أو مدير آخر عرضها أو نسخها أو الوصول إليها.`
                  : `Personal account links owned by ${OWNER_EMAIL} are encrypted with AES-GCM and strictly inaccessible to any other user or admin.`}
              </p>
            </div>
          ) : !ownerVaultUnlocked ? (
            <form onSubmit={handleUnlockVault} className="mx-auto max-w-md space-y-4 py-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isAR ? 'فتح خزنة روابط المالك المشفرة' : 'Unlock Owner Encrypted Vault'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {hasEncryptedOwnerVault()
                      ? isAR
                        ? 'أدخل كلمة مرور المالك لفك التشفير محلياً في الذاكرة المؤقتة فقط.'
                        : 'Enter your Owner passcode to decrypt links into active memory only.'
                      : isAR
                        ? 'أنشئ/أدخل كلمة مرور المالك لتهيئة الخزنة المشفرة (AES-256-GCM).'
                        : 'Enter your Owner passcode to initialize your AES-256-GCM encrypted vault.'}
                  </p>
                </div>
              </div>

              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={vaultPasscode}
                  onChange={(e) => setVaultPasscode(e.target.value)}
                  placeholder={isAR ? 'كلمة مرور المالك' : 'Owner Passcode'}
                  className={`${inputCls} pe-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  className="absolute end-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={unlocking || !vaultPasscode}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                {isAR ? 'فتح الخزنة المشفرة' : 'Decrypt & Open Vault'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveVault} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isAR
                      ? `الخزنة مفتوحة للمالك فقط (${OWNER_EMAIL}) — التشفير نشط`
                      : `Vault Unlocked for Owner (${OWNER_EMAIL}) — AES-256-GCM Active`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onLockOwnerVault}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {isAR ? 'قفل الخزنة الآن' : 'Lock Vault Now'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {isAR ? 'رابط مشروع Google Apps Script الخاص بك' : 'Private Google Apps Script Project URL'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      dir="ltr"
                      value={vaultAppsUrl}
                      onChange={(e) => setVaultAppsUrl(e.target.value)}
                      placeholder="https://script.google.com/home/projects/.../edit"
                      className={`${inputCls} font-mono`}
                    />
                    {isSafeHttpUrl(vaultAppsUrl) && (
                      <a
                        href={vaultAppsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-blue-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {isAR ? 'رابط Webhook الخاص (/exec)' : 'Private Apps Script Webhook (/exec)'}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={vaultWebhookUrl}
                    onChange={(e) => setVaultWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              {/* Additional Private Links */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {isAR ? 'روابط شخصية محمية إضافية (Google Drive / Forms / API)' : 'Additional Private Owner Links'}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder={isAR ? 'اسم الرابط' : 'Link Label'}
                    className={`${inputCls} sm:col-span-3`}
                  />
                  <select
                    value={linkCategory}
                    onChange={(e) => setLinkCategory(e.target.value as PrivateOwnerLink['category'])}
                    className={`${inputCls} sm:col-span-2`}
                  >
                    <option value="AppsScript">AppsScript</option>
                    <option value="Webhook">Webhook</option>
                    <option value="Drive">Drive</option>
                    <option value="Personal">Personal</option>
                  </select>
                  <input
                    type="url"
                    dir="ltr"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className={`${inputCls} font-mono sm:col-span-5`}
                  />
                  <button
                    type="button"
                    onClick={handleAddPrivateLink}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-700 sm:col-span-2 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAR ? 'إضافة' : 'Add'}
                  </button>
                </div>

                {vaultLinks.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {vaultLinks.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            <span>{lnk.label}</span>
                            <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                              {lnk.category}
                            </span>
                          </div>
                          <div dir="ltr" className="truncate font-mono text-[11px] text-slate-500">
                            {lnk.url}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(lnk.url);
                              onNotify(isAR ? 'تم نسخ الرابط.' : 'Link copied.', 'success');
                            }}
                            className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {isSafeHttpUrl(lnk.url) && (
                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-md border border-slate-200 p-1 text-blue-600 hover:bg-slate-100 dark:border-slate-700 dark:text-blue-400"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setVaultLinks((prev) => prev.filter((x) => x.id !== lnk.id))}
                            className="rounded-md border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {isAR ? 'حفظ وتشفير الخزنة' : 'Save & Encrypt Vault'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* SECTION 3: SECURITY AUDIT LOG */}
      {section === 'audit' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isAR ? 'سجل الأمان ومحاولات الوصول' : 'Security & Access Audit Trail'}
            </h2>
            <div className="flex items-center gap-2">
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value as 'all' | 'blocked')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="all">{isAR ? 'جميع السجلات' : 'All Events'}</option>
                <option value="blocked">{isAR ? 'المحاولات المرفوضة فقط' : 'Blocked Only'}</option>
              </select>
              {isTrueOwner && securityLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearSecurityLogs}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 cursor-pointer"
                >
                  {isAR ? 'مسح السجل' : 'Clear Log'}
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 max-h-[380px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full border-collapse text-start text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
                <tr>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">
                    {isAR ? 'الوقت' : 'Timestamp'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">
                    {isAR ? 'المستخدم' : 'Actor'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">
                    {isAR ? 'الحدث' : 'Action'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start font-semibold dark:border-slate-800">
                    {isAR ? 'الهدف' : 'Target'}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-end font-semibold dark:border-slate-800">
                    {isAR ? 'الحالة' : 'Status'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {!filteredLogs.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                      {isAR ? 'لا توجد أحداث أمنية مسجلة بعد.' : 'No security events logged yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-slate-100 hover:bg-slate-50/70 dark:border-slate-800/80 dark:hover:bg-slate-900/50"
                    >
                      <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {log.timestamp.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                        {log.actorName}{' '}
                        <span className="font-mono text-[10px] text-slate-400">({log.actorRole})</span>
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{log.action}</td>
                      <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-500">
                        {log.target || '—'}
                      </td>
                      <td className="px-3 py-2 text-end">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            log.status === 'blocked'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {log.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
