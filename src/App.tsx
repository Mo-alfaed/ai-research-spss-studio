import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Command,
  Crown,
  Download,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
  Workflow,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  AccountStatus,
  AuditLogEntry,
  AuditResultRow,
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  DataCell,
  DataColumn,
  DataRow,
  DEFAULT_GITHUB_REPO,
  OWNER_EMAIL,
  OutputLang,
  OwnerVaultPayload,
  PinnedAnalysisResult,
  ReliabilitySummary,
  ResearchProjectMeta,
  ResearcherAccount,
  SecurityAuditEntry,
  StudioSettings,
  TabId,
  ThemeMode,
  UpdaterStatusPayload,
  UserPermissions,
  UserRole,
} from './types/research';
import { buildSampleDemoDataset, downloadBlob, inferColumnTypes } from './utils/datasetHelpers';
import {
  defaultPermissionsForRole,
  hasEncryptedOwnerVault,
  hashPasswordLocal,
  loadEncryptedOwnerVault,
  saveEncryptedOwnerVault,
} from './utils/securityVault';
import { DashboardTab } from './components/DashboardTab';
import { ProjectsHubTab } from './components/ProjectsHubTab';
import { DataGridTab } from './components/DataGridTab';
import { SampleSizeTab } from './components/SampleSizeTab';
import { DataSimulatorTab } from './components/DataSimulatorTab';
import { GoogleFormTab } from './components/GoogleFormTab';
import { AppsScriptTab } from './components/AppsScriptTab';
import { AuditCleaningTab } from './components/AuditCleaningTab';
import { ReliabilityTab } from './components/ReliabilityTab';
import { StatisticalAnalysisTab } from './components/StatisticalAnalysisTab';
import { SpssSyntaxTab } from './components/SpssSyntaxTab';
import { ApaReporterTab } from './components/ApaReporterTab';
import { AdminManagerTab } from './components/AdminManagerTab';
import { SettingsAboutTab } from './components/SettingsAboutTab';
import { UpdateModal } from './components/UpdateModal';
import { BrandMark, LoginScreen } from './components/LoginScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { UserAvatar, isSafeAvatarDataUrl } from './components/UserAvatar';

const SETTINGS_STORAGE_KEY = 'ai_research_spss_studio_settings_v1';
const WORKSPACE_STORAGE_KEY = 'amjad_research_projects_workspace_v1';
const ACCOUNTS_STORAGE_KEY = 'amjad_statlab_accounts_v1';
const ACTIVE_SESSION_KEY = 'amjad_statlab_session_v1';
const SECURITY_LOGS_STORAGE_KEY = 'alfaed_security_logs_v1';

interface ProjectSnapshotData {
  columns: DataColumn[];
  rows: DataRow[];
  auditResults: AuditResultRow[];
  reliability: ReliabilitySummary | null;
  auditLog: AuditLogEntry[];
  pinnedAnalyses: PinnedAnalysisResult[];
}

interface WorkspaceStore {
  projects: ResearchProjectMeta[];
  activeProjectId: string;
  snapshots: Record<string, ProjectSnapshotData>;
}

interface ActiveSession {
  authenticated: boolean;
  accountId: string | null;
  displayName: string;
  isGuest: boolean;
}

function createDefaultProject(): ResearchProjectMeta {
  const now = new Date().toISOString();
  return {
    id: 'proj_default_1',
    title: 'Alfaed State lab — Study 1',
    domain: 'Medical & Health Sciences',
    studyDesign: 'Quasi-Experimental Pre-Post',
    methodologyNotes: '',
    researchQuestions: '',
    hypotheses: '',
    datasetVersion: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const DEFAULT_SETTINGS: StudioSettings = {
  researcherName: 'Mohammed Al-Faed',
  uiLang: 'EN',
  outputLang: 'EN',
  theme: 'light',
  webhookUrl: '',
  appsScriptProjectUrl: '',
  githubRepo: DEFAULT_GITHUB_REPO,
  updateUrl: '',
  autoCheckUpdates: true,
  autoDownloadUpdates: true,
};

function normalizeAccount(raw: Partial<ResearcherAccount>): ResearcherAccount | null {
  if (!raw.id || !raw.email || !raw.passwordHash) return null;
  const isOwnerEmail = raw.email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();
  const role: UserRole =
    raw.role && ['owner', 'admin', 'researcher', 'viewer'].includes(raw.role)
      ? raw.role
      : isOwnerEmail
        ? 'owner'
        : 'researcher';
  const status: AccountStatus = raw.status === 'suspended' ? 'suspended' : 'active';
  const defaults = defaultPermissionsForRole(role);
  const permissions: UserPermissions = raw.permissions
    ? {
        canEditData: Boolean(raw.permissions.canEditData),
        canRunAnalysis: Boolean(raw.permissions.canRunAnalysis),
        canExportData: Boolean(raw.permissions.canExportData),
        canManageUsers: isOwnerEmail ? true : Boolean(raw.permissions.canManageUsers),
        // Never allow private links permission for any account other than the true Owner
        canAccessPrivateLinks:
          role === 'owner' && isOwnerEmail ? Boolean(raw.permissions.canAccessPrivateLinks) : false,
      }
    : defaults;

  return {
    id: raw.id,
    fullName: raw.fullName || 'Researcher',
    email: raw.email,
    institution: raw.institution || '',
    specialty: raw.specialty || '',
    avatar: isSafeAvatarDataUrl(raw.avatar) ? raw.avatar : undefined,
    avatarColor: raw.avatarColor || 'cobalt',
    role,
    status,
    permissions,
    passwordHash: raw.passwordHash,
    salt: raw.salt,
    createdAt: raw.createdAt || new Date().toISOString(),
    lastLoginAt: raw.lastLoginAt || new Date().toISOString(),
  };
}

function compareSemver(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

type NavGroupKey = 'StudyData' | 'Diagnostics' | 'Reporting' | 'System';

interface NavItemDef {
  id: TabId;
  labelEn: string;
  labelAr: string;
  group: NavGroupKey;
  icon: React.ComponentType<{ className?: string }>;
  requiresManager?: boolean;
}

const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'dashboard',
    labelEn: 'Executive Dashboard',
    labelAr: 'لوحة التحكم التفاعلية',
    group: 'StudyData',
    icon: LayoutDashboard,
  },
  {
    id: 'projects',
    labelEn: 'Projects & Bundle',
    labelAr: 'المشاريع وحزمة التسليم',
    group: 'StudyData',
    icon: FolderKanban,
  },
  {
    id: 'grid',
    labelEn: 'Data Grid & Coding',
    labelAr: 'جدول البيانات والتكويد',
    group: 'StudyData',
    icon: Table2,
  },
  {
    id: 'sample',
    labelEn: 'Sample Size Calc',
    labelAr: 'حاسبة حجم العينة',
    group: 'StudyData',
    icon: Calculator,
  },
  {
    id: 'simulator',
    labelEn: 'Data Simulator',
    labelAr: 'محاكي البيانات',
    group: 'StudyData',
    icon: Sparkles,
  },
  {
    id: 'audit',
    labelEn: 'Audit & Auto-Optimize',
    labelAr: 'التدقيق والتحسين التلقائي',
    group: 'Diagnostics',
    icon: CheckSquare,
  },
  {
    id: 'reliability',
    labelEn: 'Reliability (α / ω)',
    labelAr: 'الثبات (α / ω)',
    group: 'Diagnostics',
    icon: BarChart3,
  },
  {
    id: 'analysis',
    labelEn: 'Analysis Engine',
    labelAr: 'محرك التحليل الإحصائي',
    group: 'Diagnostics',
    icon: Activity,
  },
  {
    id: 'spss',
    labelEn: 'SPSS Syntax Studio',
    labelAr: 'أوامر SPSS',
    group: 'Reporting',
    icon: Code2,
  },
  {
    id: 'apa',
    labelEn: 'APA 7th Reporter',
    labelAr: 'تقارير النتائج (APA / PDF)',
    group: 'Reporting',
    icon: BookOpen,
  },
  {
    id: 'gform',
    labelEn: 'Google Form Builder',
    labelAr: 'منشئ نماذج Google',
    group: 'System',
    icon: FileText,
  },
  {
    id: 'apps_script',
    labelEn: 'Apps Script Hub',
    labelAr: 'مركز Apps Script',
    group: 'System',
    icon: Workflow,
  },
  {
    id: 'admin',
    labelEn: 'Program & User Manager',
    labelAr: 'إدارة البرنامج والمستخدمين',
    group: 'System',
    icon: ShieldCheck,
    requiresManager: true,
  },
  {
    id: 'settings',
    labelEn: 'Settings & Account',
    labelAr: 'الإعدادات والحساب',
    group: 'System',
    icon: Settings,
  },
];

const NAV_GROUPS: { key: NavGroupKey; labelEn: string; labelAr: string }[] = [
  { key: 'StudyData', labelEn: 'Workspace & Data', labelAr: 'لوحة العمل والبيانات' },
  { key: 'Diagnostics', labelEn: 'Diagnostics & Engine', labelAr: 'الفحص والتحليل' },
  { key: 'Reporting', labelEn: 'Syntax & Reporting', labelAr: 'SPSS والتقارير' },
  { key: 'System', labelEn: 'Admin, Sync & Account', labelAr: 'الإدارة والأتمتة' },
];

interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [accounts, setAccounts] = useState<ResearcherAccount[]>(() => {
    try {
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => normalizeAccount(item as Partial<ResearcherAccount>))
            .filter((x): x is ResearcherAccount => x !== null);
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [session, setSession] = useState<ActiveSession>(() => {
    try {
      const raw =
        localStorage.getItem(ACTIVE_SESSION_KEY) || sessionStorage.getItem(ACTIVE_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveSession;
        if (parsed?.authenticated) return parsed;
      }
    } catch {
      // ignore
    }
    return {
      authenticated: false,
      accountId: null,
      displayName: 'Mohammed Al-Faed',
      isGuest: false,
    };
  });

  const [settings, setSettings] = useState<StudioSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const outLang: OutputLang = parsed.outputLang === 'AR' ? 'AR' : 'EN';
        const uiLang: OutputLang =
          parsed.uiLang === 'AR' ? 'AR' : parsed.uiLang === 'EN' ? 'EN' : outLang;
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          uiLang,
          outputLang: outLang,
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
          // Never load private Owner URLs from unencrypted localStorage
          appsScriptProjectUrl: '',
          webhookUrl: '',
          githubRepo: parsed.githubRepo || DEFAULT_GITHUB_REPO,
          autoCheckUpdates: parsed.autoCheckUpdates !== false,
          autoDownloadUpdates: parsed.autoDownloadUpdates !== false,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const [securityLogs, setSecurityLogs] = useState<SecurityAuditEntry[]>(() => {
    try {
      const raw = localStorage.getItem(SECURITY_LOGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 200);
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Owner-only encrypted vault state lives STRICTLY in React memory (never persisted unencrypted)
  const [ownerVault, setOwnerVault] = useState<OwnerVaultPayload | null>(null);
  const [ownerVaultUnlocked, setOwnerVaultUnlocked] = useState(false);
  const [ownerServerToken, setOwnerServerToken] = useState<string | null>(null);
  const ownerPasscodeRef = useRef<string | null>(null);

  const isAR = settings.uiLang === 'AR';
  const isOutputAR = settings.outputLang === 'AR';
  const isDark = settings.theme === 'dark';

  const [workspace, setWorkspace] = useState<WorkspaceStore>(() => {
    const defProj = createDefaultProject();
    try {
      const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkspaceStore;
        if (parsed.projects?.length) {
          const migratedProjects = parsed.projects.map((proj) =>
            /^amjad\s+academic\s+research/i.test(proj.title || '')
              ? {
                  ...proj,
                  title: proj.title.replace(/^amjad\s+academic\s+research/i, BRAND_NAME_EN),
                }
              : proj
          );
          return {
            projects: migratedProjects,
            activeProjectId: parsed.activeProjectId || migratedProjects[0].id,
            snapshots: parsed.snapshots || {},
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return {
      projects: [defProj],
      activeProjectId: defProj.id,
      snapshots: {
        [defProj.id]: {
          columns: [],
          rows: [],
          auditResults: [],
          reliability: null,
          auditLog: [],
          pinnedAnalyses: [],
        },
      },
    };
  });

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ||
      workspace.projects[0],
    [workspace]
  );

  const activeSnapshot: ProjectSnapshotData = useMemo(
    () =>
      workspace.snapshots[activeProject.id] || {
        columns: [],
        rows: [],
        auditResults: [],
        reliability: null,
        auditLog: [],
        pinnedAnalyses: [],
      },
    [workspace.snapshots, activeProject.id]
  );

  const { columns, rows, auditResults, reliability, auditLog, pinnedAnalyses } = activeSnapshot;

  const [simN, setSimN] = useState<number>(150);
  const [studyObjectives, setStudyObjectives] = useState<string>('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [currentVersion, setCurrentVersion] = useState(APP_VERSION);
  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatusPayload>({ state: 'idle' });
  const [printReportText, setPrintReportText] = useState<string>('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const autoCheckedRef = useRef(false);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === session.accountId) || null,
    [accounts, session.accountId]
  );

  const currentUserRole: UserRole = useMemo(() => {
    if (session.isGuest || !session.authenticated) return 'viewer';
    return activeAccount?.role || 'researcher';
  }, [session.isGuest, session.authenticated, activeAccount]);

  const currentPermissions: UserPermissions = useMemo(() => {
    if (session.isGuest || !session.authenticated) {
      return {
        canEditData: true,
        canRunAnalysis: true,
        canExportData: false,
        canManageUsers: false,
        canAccessPrivateLinks: false,
      };
    }
    const base = activeAccount?.permissions || defaultPermissionsForRole(currentUserRole);
    const isTrueOwnerEmail =
      (activeAccount?.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase();
    return {
      ...base,
      canAccessPrivateLinks:
        currentUserRole === 'owner' && isTrueOwnerEmail && Boolean(base.canAccessPrivateLinks),
    };
  }, [session.isGuest, session.authenticated, activeAccount, currentUserRole]);

  const canAccessPrivateLinks =
    !session.isGuest &&
    currentUserRole === 'owner' &&
    currentPermissions.canAccessPrivateLinks;

  const canManageUsers =
    !session.isGuest && (currentUserRole === 'owner' || currentPermissions.canManageUsers);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !item.requiresManager || canManageUsers),
    [canManageUsers]
  );

  const logSecurity = useCallback(
    (
      action: string,
      status: 'allowed' | 'blocked',
      target?: string,
      actorOverride?: { name: string; role: UserRole | 'system' }
    ) => {
      const entry: SecurityAuditEntry = {
        id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorName: actorOverride?.name || activeAccount?.fullName || session.displayName || 'System',
        actorRole: actorOverride?.role || (session.authenticated ? currentUserRole : 'system'),
        action,
        target,
        status,
      };
      setSecurityLogs((prev) => [entry, ...prev].slice(0, 200));
    },
    [activeAccount?.fullName, session.displayName, session.authenticated, currentUserRole]
  );

  useEffect(() => {
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    } catch {
      // ignore
    }
  }, [accounts]);

  useEffect(() => {
    try {
      localStorage.setItem(SECURITY_LOGS_STORAGE_KEY, JSON.stringify(securityLogs));
    } catch {
      // ignore
    }
  }, [securityLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // storage quota exceeded on huge datasets; keep in memory safely
    }
  }, [workspace]);

  useEffect(() => {
    try {
      // Strip private Owner URLs before persisting settings to localStorage
      const sanitized: StudioSettings = {
        ...settings,
        appsScriptProjectUrl: '',
        webhookUrl: '',
      };
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Auto-sign out if active account was suspended or if viewer is on restricted admin tab
  useEffect(() => {
    if (session.authenticated && !session.isGuest && activeAccount?.status === 'suspended') {
      ownerPasscodeRef.current = null;
      setOwnerVault(null);
      setOwnerVaultUnlocked(false);
      setOwnerServerToken(null);
      setSession({
        authenticated: false,
        accountId: null,
        displayName: settings.researcherName,
        isGuest: false,
      });
    }
  }, [session.authenticated, session.isGuest, activeAccount?.status, settings.researcherName]);

  useEffect(() => {
    if (activeTab === 'admin' && !canManageUsers) {
      setActiveTab('dashboard');
    }
  }, [activeTab, canManageUsers]);

  // Sync theme class, UI language direction, and localized page title globally
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    root.dir = isAR ? 'rtl' : 'ltr';
    root.lang = isAR ? 'ar' : 'en';
    document.title = isAR ? `${BRAND_NAME_AR} — ${BRAND_NAME_EN}` : `${BRAND_NAME_EN} — Mohammed Al-Faed`;
  }, [settings.theme, isAR]);

  // Sync local studyObjectives input when switching projects
  useEffect(() => {
    setStudyObjectives(activeProject.researchQuestions || '');
  }, [activeProject.id]);

  // Global keyboard shortcuts (Ctrl/Cmd+K quick switcher, Escape) & outside-click close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!session.authenticated) return;
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        setCommandQuery('');
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setProfileMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [session.authenticated]);

  const notify = useCallback(
    (message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  // Subscribe to Electron auto-updater events when running as desktop .exe
  useEffect(() => {
    const bridge = window.studioUpdater;
    if (!bridge?.isDesktop) return;
    bridge
      .getVersion()
      .then((ver) => {
        if (ver) setCurrentVersion(ver);
      })
      .catch(() => {});
    return bridge.onStatus((payload) => {
      setUpdaterStatus(payload);
      if (payload.state === 'available' && payload.version) {
        notify(
          isAR ? `يتوفر تحديث جديد: v${payload.version}` : `New update available: v${payload.version}`,
          'info'
        );
      } else if (payload.state === 'downloaded' && payload.version) {
        notify(
          isAR
            ? `تم تنزيل التحديث v${payload.version} وجاهز للتثبيت.`
            : `Update v${payload.version} downloaded and ready to install.`,
          'success'
        );
      }
    });
  }, [isAR, notify]);

  const lockOwnerVault = useCallback(() => {
    ownerPasscodeRef.current = null;
    setOwnerVault(null);
    setOwnerVaultUnlocked(false);
    setOwnerServerToken(null);
  }, []);

  const unlockOwnerVaultWithAccount = useCallback(
    async (
      passcode: string,
      accountOverride?: ResearcherAccount | null
    ): Promise<boolean> => {
      const targetAcc = accountOverride ?? activeAccount;
      const cleanPass = passcode;
      const isOwnerEmail =
        (targetAcc?.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase();

      if (!targetAcc || targetAcc.role !== 'owner' || !isOwnerEmail) {
        logSecurity('Unlock Owner Vault', 'blocked', 'Non-owner attempted vault unlock');
        return false;
      }

      let localPayload: OwnerVaultPayload | null = null;
      let verifiedLocally = false;

      if (hasEncryptedOwnerVault()) {
        try {
          localPayload = await loadEncryptedOwnerVault(cleanPass);
          verifiedLocally = Boolean(localPayload);
        } catch {
          verifiedLocally = false;
        }
      } else {
        const expectedHash = await hashPasswordLocal(cleanPass, targetAcc.salt || 'alfaed_v2');
        if (expectedHash === targetAcc.passwordHash) {
          verifiedLocally = true;
          localPayload = { appsScriptProjectUrl: '', webhookUrl: '', privateLinks: [] };
        }
      }

      // Best-effort sync with local Express Owner API (offline-safe if running statically / Electron)
      let token: string | null = null;
      let serverVault: OwnerVaultPayload | null = null;
      try {
        const statusResp = await fetch('/api/owner/status');
        if (statusResp.ok) {
          const statusData = (await statusResp.json()) as { configured?: boolean };
          if (!statusData.configured && verifiedLocally) {
            const claimResp = await fetch('/api/owner/claim', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: OWNER_EMAIL, passcode: cleanPass }),
            });
            if (claimResp.ok) {
              const claimData = (await claimResp.json()) as { token?: string };
              token = claimData.token || null;
            }
          } else {
            const loginResp = await fetch('/api/owner/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: OWNER_EMAIL, passcode: cleanPass }),
            });
            if (loginResp.ok) {
              const loginData = (await loginResp.json()) as { token?: string };
              token = loginData.token || null;
            }
          }

          if (token) {
            const vResp = await fetch('/api/owner/vault', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (vResp.ok) {
              const vData = (await vResp.json()) as OwnerVaultPayload & {
                vault?: OwnerVaultPayload;
              };
              const fetchedVault =
                vData.vault ||
                (typeof vData.appsScriptProjectUrl === 'string' ||
                typeof vData.webhookUrl === 'string' ||
                Array.isArray(vData.privateLinks)
                  ? {
                      appsScriptProjectUrl: vData.appsScriptProjectUrl || '',
                      webhookUrl: vData.webhookUrl || '',
                      privateLinks: Array.isArray(vData.privateLinks) ? vData.privateLinks : [],
                    }
                  : null);
              if (fetchedVault) serverVault = fetchedVault;
            }
          }
        }
      } catch {
        // Running offline or packaged without Express server; local AES-GCM remains authoritative
      }

      if (!verifiedLocally && !token) {
        logSecurity('Unlock Owner Vault', 'blocked', 'Invalid owner passcode');
        return false;
      }

      const mergedVault: OwnerVaultPayload =
        localPayload &&
        (localPayload.appsScriptProjectUrl ||
          localPayload.webhookUrl ||
          localPayload.privateLinks.length > 0)
          ? localPayload
          : serverVault || localPayload || { appsScriptProjectUrl: '', webhookUrl: '', privateLinks: [] };

      if (!hasEncryptedOwnerVault() || (!verifiedLocally && token)) {
        await saveEncryptedOwnerVault(mergedVault, cleanPass).catch(() => false);
      }

      ownerPasscodeRef.current = cleanPass;
      setOwnerServerToken(token);
      setOwnerVault(mergedVault);
      setOwnerVaultUnlocked(true);
      logSecurity('Unlock Owner Vault', 'allowed', 'AES-256-GCM Vault Unlocked', {
        name: targetAcc.fullName,
        role: targetAcc.role,
      });
      return true;
    },
    [activeAccount, logSecurity]
  );

  const handleSaveOwnerVault = useCallback(
    async (payload: OwnerVaultPayload, passcodeForReencrypt?: string): Promise<boolean> => {
      if (!canAccessPrivateLinks) {
        logSecurity('Save Owner Vault', 'blocked', 'Unauthorized vault write');
        return false;
      }
      const pass = passcodeForReencrypt || ownerPasscodeRef.current || '';
      if (!pass) return false;

      const savedLocal = await saveEncryptedOwnerVault(payload, pass).catch(() => false);
      setOwnerVault(payload);
      setOwnerVaultUnlocked(true);

      if (ownerServerToken) {
        try {
          await fetch('/api/owner/vault', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${ownerServerToken}`,
            },
            body: JSON.stringify(payload),
          });
        } catch {
          // Offline-safe
        }
      }

      logSecurity('Save Owner Vault', 'allowed', `Links: ${payload.privateLinks.length}`);
      return savedLocal;
    },
    [canAccessPrivateLinks, ownerServerToken, logSecurity]
  );

  const kpis = useMemo(() => {
    const n = rows.length;
    const v = columns.length;
    const total = n * v;
    let filled = 0;
    if (total > 0) {
      for (let r = 0; r < n; r++) {
        const row = rows[r];
        for (let c = 0; c < v; c++) {
          const val = row[columns[c].name];
          if (val !== null && val !== undefined && String(val).trim() !== '') {
            filled++;
          }
        }
      }
    }
    const completeness = total > 0 ? ((filled / total) * 100).toFixed(1) : '0.0';
    return { n, v, completeness };
  }, [columns, rows]);

  const updateActiveSnapshot = (updater: (prev: ProjectSnapshotData) => ProjectSnapshotData) => {
    setWorkspace((ws) => {
      const pid = ws.activeProjectId;
      const cur = ws.snapshots[pid] || {
        columns: [],
        rows: [],
        auditResults: [],
        reliability: null,
        auditLog: [],
        pinnedAnalyses: [],
      };
      return {
        ...ws,
        snapshots: { ...ws.snapshots, [pid]: updater(cur) },
      };
    });
  };

  const appendAuditLog = (
    module: string,
    action: string,
    details: string,
    bumpVersion = false,
    rowsOverride?: number
  ) => {
    setWorkspace((ws) => {
      const pid = ws.activeProjectId;
      const curSnap = ws.snapshots[pid] || {
        columns: [],
        rows: [],
        auditResults: [],
        reliability: null,
        auditLog: [],
        pinnedAnalyses: [],
      };
      const curProj = ws.projects.find((p) => p.id === pid) || ws.projects[0];
      const nextVerNum = bumpVersion ? curProj.datasetVersion + 1 : curProj.datasetVersion;
      const verStr = `v1.${nextVerNum}`;
      const entry: AuditLogEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        datasetVersion: verStr,
        module,
        action,
        details,
        rowsCount: rowsOverride ?? curSnap.rows.length,
      };
      return {
        ...ws,
        projects: ws.projects.map((p) =>
          p.id === pid
            ? { ...p, datasetVersion: nextVerNum, updatedAt: new Date().toISOString() }
            : p
        ),
        snapshots: {
          ...ws.snapshots,
          [pid]: {
            ...curSnap,
            auditLog: [entry, ...curSnap.auditLog].slice(0, 300),
          },
        },
      };
    });
  };

  const requireEditPermission = (actionLabel: string): boolean => {
    if (currentPermissions.canEditData) return true;
    logSecurity(actionLabel, 'blocked', 'Read-only account');
    notify(
      isAR ? 'حسابك للعرض فقط — لا تملك صلاحية التعديل.' : 'Read-only account: editing is disabled.',
      'error'
    );
    return false;
  };

  const handleSetDataset = (
    nextCols: DataColumn[],
    nextRows: DataRow[],
    auditInfo?: { module: string; action: string; details: string; bumpVersion?: boolean }
  ) => {
    if (!requireEditPermission('Modify Dataset')) return;
    const inferred = inferColumnTypes(nextCols, nextRows);
    updateActiveSnapshot((prev) => ({
      ...prev,
      columns: inferred,
      rows: nextRows,
      auditResults: [],
      reliability: null,
    }));
    if (auditInfo) {
      appendAuditLog(
        auditInfo.module,
        auditInfo.action,
        auditInfo.details,
        auditInfo.bumpVersion ?? true,
        nextRows.length
      );
    }
  };

  const handleUpdateColumns = (
    nextCols: DataColumn[],
    auditInfo?: { module: string; action: string; details: string; bumpVersion?: boolean }
  ) => {
    if (!requireEditPermission('Update Columns')) return;
    updateActiveSnapshot((prev) => ({ ...prev, columns: nextCols }));
    if (auditInfo) {
      appendAuditLog(auditInfo.module, auditInfo.action, auditInfo.details, auditInfo.bumpVersion);
    }
  };

  const handleUpdateCell = (rowIndex: number, colName: string, value: DataCell) => {
    if (!requireEditPermission('Edit Data Cell')) return;
    updateActiveSnapshot((prev) => {
      const copy = prev.rows.slice();
      copy[rowIndex] = { ...copy[rowIndex], [colName]: value };
      return {
        ...prev,
        rows: copy,
        columns: inferColumnTypes(prev.columns, copy),
      };
    });
  };

  const handleAddRow = () => {
    if (!requireEditPermission('Add Case Row')) return;
    if (!columns.length) {
      notify(
        isAR
          ? 'حمّل بيانات أو قم بمحاكاة بيانات قبل إضافة حالة جديدة.'
          : 'Load or simulate a dataset before adding a case.',
        'warning'
      );
      return;
    }
    const blank: DataRow = {};
    columns.forEach((c) => {
      blank[c.name] = '';
    });
    updateActiveSnapshot((prev) => ({ ...prev, rows: [...prev.rows, blank] }));
    appendAuditLog('Data Grid', 'Added Case', 'Appended 1 blank case row.', true, rows.length + 1);
  };

  const handleAddColumn = (name: string) => {
    if (!requireEditPermission('Add Variable Column')) return;
    updateActiveSnapshot((prev) => ({
      ...prev,
      columns: [...prev.columns, { name, type: 'string', measure: 'nominal' }],
      rows: prev.rows.map((r) => ({ ...r, [name]: '' })),
    }));
    appendAuditLog('Data Grid', 'Added Variable', `Created column "${name}".`, true);
    notify(isAR ? `تمت إضافة المتغير "${name}".` : `Added variable "${name}".`, 'success');
  };

  const handleClearDataset = () => {
    if (!requireEditPermission('Clear Dataset')) return;
    updateActiveSnapshot((prev) => ({
      ...prev,
      columns: [],
      rows: [],
      auditResults: [],
      reliability: null,
    }));
    appendAuditLog('Data Grid', 'Cleared Dataset', 'Cleared workspace dataset.', true, 0);
    notify(isAR ? 'تم مسح مساحة العمل.' : 'Workspace cleared.', 'warning');
  };

  const handleLoadSample = () => {
    const demo = buildSampleDemoDataset();
    handleSetDataset(demo.columns, demo.rows, {
      module: 'Data Grid',
      action: isAR ? 'تحميل بيانات تجريبية' : 'Loaded Demo Dataset',
      details: 'Loaded N=120 study dataset with missing cells and outliers.',
      bumpVersion: true,
    });
    notify(
      isAR
        ? 'تم تحميل بيانات تجريبية (N=120 مع قيم مفقودة ومتطرفة لاختبار مختبر التدقيق).'
        : 'Loaded demo study dataset (N=120, with intentional missing cells and outliers for Audit Lab testing).',
      'success'
    );
  };

  const handleCreateProject = (title: string, domain: string, studyDesign: string) => {
    if (!requireEditPermission('Create Project')) return;
    const now = new Date().toISOString();
    const id = `proj_${Date.now()}`;
    const newProj: ResearchProjectMeta = {
      id,
      title,
      domain,
      studyDesign,
      methodologyNotes: '',
      researchQuestions: '',
      hypotheses: '',
      datasetVersion: 0,
      createdAt: now,
      updatedAt: now,
    };
    setWorkspace((ws) => ({
      projects: [newProj, ...ws.projects],
      activeProjectId: id,
      snapshots: {
        ...ws.snapshots,
        [id]: {
          columns: [],
          rows: [],
          auditResults: [],
          reliability: null,
          auditLog: [
            {
              id: `log_${Date.now()}`,
              timestamp: now,
              datasetVersion: 'v1.0',
              module: 'Project Hub',
              action: 'Project Created',
              details: `${title} (${domain})`,
              rowsCount: 0,
            },
          ],
          pinnedAnalyses: [],
        },
      },
    }));
    notify(
      isAR ? `تم إنشاء وتفعيل المشروع "${title}".` : `Created and activated "${title}".`,
      'success'
    );
  };

  const handleDeleteProject = (id: string) => {
    if (!requireEditPermission('Delete Project')) return;
    if (workspace.projects.length <= 1) return;
    setWorkspace((ws) => {
      const remaining = ws.projects.filter((p) => p.id !== id);
      const nextSnaps = { ...ws.snapshots };
      delete nextSnaps[id];
      return {
        projects: remaining,
        activeProjectId: ws.activeProjectId === id ? remaining[0].id : ws.activeProjectId,
        snapshots: nextSnaps,
      };
    });
    notify(isAR ? 'تم حذف المشروع.' : 'Project deleted.', 'warning');
  };

  const handleUpdateProjectMeta = (patch: Partial<ResearchProjectMeta>) => {
    if (!currentPermissions.canEditData) return;
    setWorkspace((ws) => ({
      ...ws,
      projects: ws.projects.map((p) =>
        p.id === ws.activeProjectId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
      ),
    }));
  };

  const handleExportBackupJson = () => {
    if (!currentPermissions.canExportData) {
      logSecurity('Export Backup JSON', 'blocked', 'Export permission denied');
      notify(
        isAR ? 'لا تملك صلاحية تصدير الملفات.' : 'Export permission is disabled for this role.',
        'error'
      );
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      project: activeProject,
      snapshot: activeSnapshot,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `Alfaed_StateLab_Backup_${stamp}.json`
    );
    notify(isAR ? 'تم تنزيل ملف النسخ الاحتياطي (.json).' : 'Exported project backup (.json).', 'success');
  };

  const handleRestoreBackupJson = async (file: File) => {
    if (!requireEditPermission('Restore Project JSON')) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as {
        project?: ResearchProjectMeta;
        snapshot?: ProjectSnapshotData;
      };
      if (!parsed.project || !parsed.snapshot) {
        throw new Error('Invalid project backup JSON.');
      }
      const restoredId = `proj_${Date.now()}`;
      const restoredProj: ResearchProjectMeta = {
        ...parsed.project,
        id: restoredId,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((ws) => ({
        projects: [restoredProj, ...ws.projects],
        activeProjectId: restoredId,
        snapshots: { ...ws.snapshots, [restoredId]: parsed.snapshot! },
      }));
      notify(
        isAR
          ? `تمت استعادة المشروع "${restoredProj.title}".`
          : `Restored project "${restoredProj.title}".`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  const handlePrintResultsPdf = (reportText: string) => {
    if (!currentPermissions.canExportData) {
      logSecurity('Print/Export PDF', 'blocked', 'Export permission denied');
      notify(
        isAR ? 'لا تملك صلاحية تصدير PDF في هذا الحساب.' : 'Export permission is disabled for this role.',
        'error'
      );
      return;
    }
    setPrintReportText(reportText);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const setUiLang = (lang: OutputLang) => {
    setSettings((prev) => ({ ...prev, uiLang: lang }));
    notify(
      lang === 'AR'
        ? 'تم ضبط لغة واجهة البرنامج على العربية (مع إمكانية اختيار لغة المخرجات بشكل مستقل).'
        : 'Program interface switched to English (Outputs language remains independent).',
      'info'
    );
  };

  const setOutputLang = (lang: OutputLang) => {
    setSettings((prev) => ({ ...prev, outputLang: lang }));
    notify(
      isAR
        ? lang === 'AR'
          ? 'تم ضبط لغة المخرجات والتقارير على العربية.'
          : 'تم ضبط لغة المخرجات والتقارير على الإنجليزية.'
        : lang === 'AR'
          ? 'Outputs & reports language set to Arabic.'
          : 'Outputs & reports language set to English.',
      'info'
    );
  };

  const toggleTheme = () => {
    const next: ThemeMode = isDark ? 'light' : 'dark';
    setSettings((prev) => ({ ...prev, theme: next }));
    notify(
      isAR
        ? next === 'light'
          ? 'تم التبديل إلى المظهر الفاتح.'
          : 'تم التبديل إلى المظهر الداكن.'
        : next === 'light'
          ? 'Switched to Light theme.'
          : 'Switched to Dark theme.',
      'info'
    );
  };

  const persistSession = (next: ActiveSession, remember: boolean) => {
    setSession(next);
    try {
      if (remember) {
        localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(next));
        sessionStorage.removeItem(ACTIVE_SESSION_KEY);
      } else {
        sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(next));
        localStorage.removeItem(ACTIVE_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  };

  const handleUpdateOwnProfile = (patch: {
    fullName?: string;
    avatar?: string;
    avatarColor?: string;
  }) => {
    setSettings((prev) => ({
      ...prev,
      researcherName: patch.fullName !== undefined ? patch.fullName : prev.researcherName,
      avatar: 'avatar' in patch ? patch.avatar : prev.avatar,
      avatarColor: patch.avatarColor !== undefined ? patch.avatarColor : prev.avatarColor,
    }));

    if (!session.isGuest && session.accountId) {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === session.accountId
            ? {
                ...a,
                fullName: patch.fullName !== undefined ? patch.fullName : a.fullName,
                avatar: 'avatar' in patch ? patch.avatar : a.avatar,
                avatarColor: patch.avatarColor !== undefined ? patch.avatarColor : a.avatarColor,
              }
            : a
        )
      );
    }

    if (patch.fullName !== undefined) {
      const nextSession: ActiveSession = {
        ...session,
        displayName: patch.fullName || session.displayName,
      };
      setSession(nextSession);
      try {
        if (localStorage.getItem(ACTIVE_SESSION_KEY)) {
          localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(nextSession));
        } else if (sessionStorage.getItem(ACTIVE_SESSION_KEY)) {
          sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(nextSession));
        }
      } catch {
        // ignore
      }
    }
  };

  const handleLoginSuccess = (
    account: ResearcherAccount,
    remember: boolean,
    rawPassword?: string
  ) => {
    setAccounts((prev) => prev.map((a) => (a.id === account.id ? account : a)));
    setSettings((prev) => ({
      ...prev,
      researcherName: account.fullName,
      avatar: account.avatar,
      avatarColor: account.avatarColor || prev.avatarColor || 'cobalt',
    }));
    persistSession(
      {
        authenticated: true,
        accountId: account.id,
        displayName: account.fullName,
        isGuest: false,
      },
      remember
    );
    setActiveTab('dashboard');

    if (
      account.role === 'owner' &&
      account.email.toLowerCase() === OWNER_EMAIL.toLowerCase() &&
      rawPassword
    ) {
      void unlockOwnerVaultWithAccount(rawPassword, account);
    } else {
      lockOwnerVault();
    }

    logSecurity('User Sign In', 'allowed', account.email, {
      name: account.fullName,
      role: account.role,
    });
    notify(isAR ? `مرحباً ${account.fullName}` : `Welcome back, ${account.fullName}`, 'success');
  };

  const handleRegisterAccount = (
    account: ResearcherAccount,
    remember: boolean,
    rawPassword?: string
  ) => {
    setAccounts((prev) => [account, ...prev]);
    setSettings((prev) => ({
      ...prev,
      researcherName: account.fullName,
      avatar: account.avatar,
      avatarColor: account.avatarColor || prev.avatarColor || 'cobalt',
    }));
    persistSession(
      {
        authenticated: true,
        accountId: account.id,
        displayName: account.fullName,
        isGuest: false,
      },
      remember
    );
    setActiveTab('dashboard');

    if (
      account.role === 'owner' &&
      account.email.toLowerCase() === OWNER_EMAIL.toLowerCase() &&
      rawPassword
    ) {
      const emptyVault: OwnerVaultPayload = {
        appsScriptProjectUrl: '',
        webhookUrl: '',
        privateLinks: [],
      };
      ownerPasscodeRef.current = rawPassword;
      setOwnerVault(emptyVault);
      setOwnerVaultUnlocked(true);
      void saveEncryptedOwnerVault(emptyVault, rawPassword).catch(() => false);
      void fetch('/api/owner/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: OWNER_EMAIL, passcode: rawPassword }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { token?: string } | null) => {
          if (d?.token) setOwnerServerToken(d.token);
        })
        .catch(() => {});
    } else {
      lockOwnerVault();
    }

    logSecurity('Account Created', 'allowed', `${account.email} (${account.role})`, {
      name: account.fullName,
      role: account.role,
    });
    notify(
      isAR
        ? `تم إنشاء حساب "${account.fullName}" بنجاح.`
        : `Created account "${account.fullName}".`,
      'success'
    );
  };

  const handleQuickGuestLogin = () => {
    lockOwnerVault();
    setSettings((prev) => ({ ...prev, avatar: undefined }));
    const guestName = isAR ? 'زائر (وضع المعاينة)' : 'Guest Preview';
    persistSession(
      {
        authenticated: true,
        accountId: null,
        displayName: guestName,
        isGuest: true,
      },
      false
    );
    setActiveTab('dashboard');
    logSecurity('Guest Preview Sign In', 'allowed', 'Restricted Mode', {
      name: guestName,
      role: 'viewer',
    });
  };

  const handleSignOut = () => {
    setProfileMenuOpen(false);
    lockOwnerVault();
    setSettings((prev) => ({ ...prev, avatar: undefined }));
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    } catch {
      // ignore
    }
    logSecurity('Sign Out', 'allowed');
    setSession({
      authenticated: false,
      accountId: null,
      displayName: settings.researcherName,
      isGuest: false,
    });
  };

  const handleSaveSettingsWithVault = (next: StudioSettings) => {
    if (
      canAccessPrivateLinks &&
      ownerVaultUnlocked &&
      (next.appsScriptProjectUrl !== (ownerVault?.appsScriptProjectUrl || '') ||
        next.webhookUrl !== (ownerVault?.webhookUrl || ''))
    ) {
      const updatedVault: OwnerVaultPayload = {
        appsScriptProjectUrl: next.appsScriptProjectUrl.trim(),
        webhookUrl: next.webhookUrl.trim(),
        privateLinks: ownerVault?.privateLinks || [],
      };
      void handleSaveOwnerVault(updatedVault);
    }
    setSettings({
      ...next,
      appsScriptProjectUrl: '',
      webhookUrl: '',
    });
  };

  const handleCheckGitHubUpdates = useCallback(
    async (repoInput?: string, silent = false) => {
      const repo = (repoInput ?? settings.githubRepo)
        .trim()
        .replace(/^https?:\/\/github\.com\//i, '')
        .replace(/\/+$/, '');

      if (!repo) {
        if (!silent) {
          setUpdaterStatus({
            state: 'error',
            message: isAR
              ? 'أدخل رابط مستودع GitHub أولاً (مثال: Mo-alfaed/ai-research-spss-studio).'
              : 'Enter your GitHub repository first (e.g. Mo-alfaed/ai-research-spss-studio).',
          });
        }
        return;
      }

      if (!silent) setUpdaterStatus({ state: 'checking' });

      // 1. Prefer native Electron auto-updater when installed as Setup .exe
      const bridge = window.studioUpdater;
      if (bridge?.isDesktop) {
        try {
          const res = await bridge.checkForUpdates(repo, settings.autoDownloadUpdates);
          if (res.ok) {
            return;
          }
          if (res.reason !== 'missing-package' && res.reason !== 'not-packaged') {
            if (!silent) {
              setUpdaterStatus({ state: 'error', message: res.message || 'Update check failed.' });
            }
            return;
          }
        } catch {
          // Fall through to GitHub Releases API
        }
      }

      // 2. Fallback: GitHub Releases latest API via local Express server
      try {
        const resp = await fetch('/api/github-latest-release', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repo }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          if (!silent) {
            setUpdaterStatus({
              state: 'error',
              message: data.error || 'GitHub Releases check failed.',
            });
          }
          return;
        }
        const latest = String(data.version || '').trim();
        if (latest && compareSemver(latest, currentVersion) > 0) {
          setUpdaterStatus({
            state: 'available',
            version: latest,
            releaseNotes: data.body || '',
            releaseUrl: data.releaseUrl || '',
            downloadUrl: data.downloadUrl || '',
          });
        } else if (!silent) {
          setUpdaterStatus({ state: 'not-available', version: latest || currentVersion });
        }
      } catch (err) {
        if (!silent) {
          setUpdaterStatus({
            state: 'error',
            message: err instanceof Error ? err.message : 'Unable to reach GitHub Releases.',
          });
        }
      }
    },
    [settings.githubRepo, settings.autoDownloadUpdates, currentVersion, isAR]
  );

  // Automatic silent background update check shortly after launch
  useEffect(() => {
    if (!session.authenticated || !settings.autoCheckUpdates || autoCheckedRef.current) return;
    if (!settings.githubRepo.trim()) return;
    autoCheckedRef.current = true;
    const timer = setTimeout(() => {
      void handleCheckGitHubUpdates(settings.githubRepo, true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [session.authenticated, settings.autoCheckUpdates, settings.githubRepo, handleCheckGitHubUpdates]);

  const handleDownloadUpdate = async () => {
    const bridge = window.studioUpdater;
    if (!bridge?.isDesktop) return;
    setUpdaterStatus({ state: 'downloading', percent: 0 });
    const res = await bridge.downloadUpdate();
    if (!res.ok) {
      setUpdaterStatus({ state: 'error', message: res.message || 'Failed to download update.' });
    }
  };

  const handleInstallUpdate = () => {
    window.studioUpdater?.quitAndInstall();
  };

  const handleOpenUpdateDialog = () => {
    setUpdateModalOpen(true);
    if (settings.githubRepo.trim() && updaterStatus.state === 'idle') {
      void handleCheckGitHubUpdates(settings.githubRepo, false);
    }
  };

  const CollapseIcon = sidebarCollapsed
    ? isAR
      ? ChevronLeft
      : ChevronRight
    : isAR
      ? ChevronRight
      : ChevronLeft;

  const currentNavItem = visibleNavItems.find((item) => item.id === activeTab) || visibleNavItems[0];

  const ownerAppsScriptUrl =
    canAccessPrivateLinks && ownerVaultUnlocked ? ownerVault?.appsScriptProjectUrl || '' : '';
  const ownerWebhookUrl =
    canAccessPrivateLinks && ownerVaultUnlocked ? ownerVault?.webhookUrl || '' : '';

  if (!session.authenticated) {
    return (
      <>
        <LoginScreen
          accounts={accounts}
          uiLang={settings.uiLang}
          theme={settings.theme}
          onChangeLang={setUiLang}
          onToggleTheme={toggleTheme}
          onLoginSuccess={handleLoginSuccess}
          onRegisterAccount={handleRegisterAccount}
          onQuickGuestLogin={handleQuickGuestLogin}
          onLogSecurity={(action, status, target) => logSecurity(action, status, target)}
        />
        <OfflineIndicator uiLang={settings.uiLang} />
      </>
    );
  }

  return (
    <>
      <div
        dir={isAR ? 'rtl' : 'ltr'}
        className={`no-print flex h-screen w-screen overflow-hidden bg-[#f8fafc] text-slate-900 dark:bg-[#0b1120] dark:text-slate-100 ${
          isAR ? 'font-ar' : ''
        }`}
      >
        {/* Mobile Drawer Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/45 dark:bg-black/65 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Collapsible Sidebar */}
        <aside
          className={`fixed inset-y-0 start-0 z-40 flex flex-col border-e border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-[#111827] lg:static ${
            sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-[264px]'
          } ${
            mobileMenuOpen
              ? 'w-[264px] translate-x-0'
              : isAR
                ? 'translate-x-full lg:translate-x-0'
                : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Brand Header */}
          <div className="flex h-[68px] items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs dark:bg-blue-600">
              <BrandMark className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {isAR ? BRAND_NAME_AR : BRAND_NAME_EN}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {isAR ? 'إعداد: محمد الفائد' : 'By Mohammed Al-Faed'}
                </div>
              </div>
            )}
          </div>

          {/* Navigation Groups */}
          <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
            {NAV_GROUPS.map((group) => {
              const items = visibleNavItems.filter((item) => item.group === group.key);
              if (!items.length) return null;
              return (
                <div key={group.key} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {isAR ? group.labelAr : group.labelEn}
                    </div>
                  )}
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const label = isAR ? item.labelAr : item.labelEn;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        title={sidebarCollapsed ? label : undefined}
                        className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-start text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                        } ${
                          active
                            ? 'border-blue-200 bg-blue-50/90 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                            : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                            active
                              ? 'bg-blue-700 text-white dark:bg-blue-600'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        {!sidebarCollapsed && <span className="flex-1 truncate">{label}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Sidebar User Profile Card */}
          {!sidebarCollapsed && (
            <div className="border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setMobileMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-2 text-start transition-colors hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-500/40 cursor-pointer"
              >
                <UserAvatar
                  name={session.displayName}
                  avatar={activeAccount?.avatar || settings.avatar}
                  avatarColor={activeAccount?.avatarColor || settings.avatarColor}
                  role={currentUserRole}
                  size="sm"
                  showOwnerBadge
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {session.displayName}
                  </div>
                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {activeAccount?.institution ||
                      (currentUserRole === 'owner'
                        ? isAR
                          ? 'المالك والمدير'
                          : 'System Owner'
                        : currentUserRole.toUpperCase())}
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Sidebar Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={handleSignOut}
                title={isAR ? 'تسجيل الخروج' : 'Sign Out'}
                className="inline-flex items-center gap-1.5 truncate rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{isAR ? 'تبديل الحساب' : 'Switch Account'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={isAR ? 'طي أو توسيع القائمة' : 'Toggle sidebar'}
              className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-slate-100 lg:inline-flex cursor-pointer"
            >
              <CollapseIcon className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top Breadcrumb, Dual Language & Controls Bar */}
          <header className="flex min-h-[68px] flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-[#111827] lg:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={isAR ? 'فتح القائمة الجانبية' : 'Open navigation menu'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 lg:hidden cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                    {activeProject.title}
                  </span>
                  <span>/</span>
                  <span className="truncate font-semibold text-blue-700 dark:text-blue-400">
                    {isAR ? currentNavItem.labelAr : currentNavItem.labelEn}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  <span>N = {kpis.n.toLocaleString()}</span>
                  <span>·</span>
                  <span>V = {kpis.v.toLocaleString()}</span>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {isAR ? 'الاكتمال' : 'Complete'}: {kpis.completeness}%
                  </span>
                  <span>·</span>
                  <span>v1.{activeProject.datasetVersion}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PWAInstallButton uiLang={settings.uiLang} />

              <button
                type="button"
                onClick={() => {
                  setCommandQuery('');
                  setCommandOpen(true);
                }}
                title={isAR ? 'الانتقال السريع (Ctrl+K)' : 'Quick Switcher (Ctrl+K)'}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 md:inline-flex cursor-pointer"
              >
                <Command className="h-3.5 w-3.5 text-slate-400" />
                <span>{isAR ? 'انتقال سريع' : 'Quick Jump'}</span>
                <kbd className="rounded border border-slate-200 bg-white px-1 py-0.2 font-mono text-[10px] text-slate-400 dark:border-slate-700 dark:bg-slate-900">
                  Ctrl+K
                </kbd>
              </button>

              {/* Profile Photo & Account Menu */}
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1 ps-1.5 pe-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <UserAvatar
                    name={session.displayName}
                    avatar={activeAccount?.avatar || settings.avatar}
                    avatarColor={activeAccount?.avatarColor || settings.avatarColor}
                    role={currentUserRole}
                    size="xs"
                    showOwnerBadge
                  />
                  <span className="hidden max-w-[115px] truncate sm:inline">
                    {session.displayName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {profileMenuOpen && (
                  <div
                    className={`absolute top-full z-40 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-[#111827] ${
                      isAR ? 'left-0' : 'right-0'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/80">
                      <UserAvatar
                        name={session.displayName}
                        avatar={activeAccount?.avatar || settings.avatar}
                        avatarColor={activeAccount?.avatarColor || settings.avatarColor}
                        role={currentUserRole}
                        size="md"
                        showOwnerBadge
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {session.displayName}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {activeAccount?.email || (isAR ? 'جلسة معاينة' : 'Preview Session')}
                        </div>
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                          {currentUserRole === 'owner' && <Crown className="h-2.5 w-2.5" />}
                          {currentUserRole.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setActiveTab('settings');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{isAR ? 'الصورة الشخصية والحساب' : 'Edit Photo & Account'}</span>
                      </button>

                      {canManageUsers && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setActiveTab('admin');
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {isAR ? 'إدارة المستخدمين والخزنة' : 'Program Manager & Vault'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{isAR ? 'تبديل الحساب / خروج' : 'Switch Account / Sign Out'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleOpenUpdateDialog}
                title={
                  isAR
                    ? 'التحقق من التحديثات (GitHub Releases)'
                    : 'Check for Updates (GitHub Releases)'
                }
                aria-label={isAR ? 'التحديثات' : 'Check for updates'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  updaterStatus.state === 'available' || updaterStatus.state === 'downloaded'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updaterStatus.state === 'checking' ? 'animate-spin' : ''}`}
                />
                {(updaterStatus.state === 'available' || updaterStatus.state === 'downloaded') && (
                  <span className="hidden md:inline">v{updaterStatus.version}</span>
                )}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={
                  isAR
                    ? isDark
                      ? 'التبديل إلى المظهر الفاتح'
                      : 'التبديل إلى المظهر الداكن'
                    : isDark
                      ? 'Switch to Light theme'
                      : 'Switch to Dark theme'
                }
                aria-label={isAR ? 'تبديل المظهر' : 'Toggle theme'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {isDark ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-600" />
                )}
              </button>

              {/* Independent UI Language Control */}
              <div
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                title={isAR ? 'لغة واجهة البرنامج' : 'Program Interface Language'}
              >
                <span className="px-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {isAR ? 'الواجهة' : 'UI'}
                </span>
                <button
                  type="button"
                  onClick={() => setUiLang('EN')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.uiLang === 'EN'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setUiLang('AR')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.uiLang === 'AR'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  ع
                </button>
              </div>

              {/* Independent Outputs Language Control */}
              <div
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                title={
                  isAR
                    ? 'لغة المخرجات والتقارير الإحصائية'
                    : 'Outputs, Reports & SPSS Language'
                }
              >
                <span className="px-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {isAR ? 'المخرجات' : 'Out'}
                </span>
                <button
                  type="button"
                  onClick={() => setOutputLang('EN')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.outputLang === 'EN'
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setOutputLang('AR')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.outputLang === 'AR'
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  ع
                </button>
              </div>
            </div>
          </header>

          {/* Active Module Viewport */}
          <main className="flex-1 overflow-y-auto bg-[#f8fafc] p-4 pb-20 dark:bg-[#0b1120] lg:p-6 lg:pb-6">
            {(updaterStatus.state === 'available' || updaterStatus.state === 'downloaded') && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 dark:border-emerald-500/30 dark:bg-emerald-950/30">
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  {updaterStatus.state === 'downloaded'
                    ? isAR
                      ? `تم تنزيل التحديث الجديد v${updaterStatus.version} وجاهز للتثبيت الآن.`
                      : `Update v${updaterStatus.version} is downloaded and ready to install.`
                    : isAR
                      ? `يتوفر إصدار جديد من ${BRAND_NAME_AR}: v${updaterStatus.version}`
                      : `A new ${BRAND_NAME_EN} release is available: v${updaterStatus.version}`}
                </div>
                <div className="flex items-center gap-2">
                  {updaterStatus.state === 'downloaded' ? (
                    <button
                      type="button"
                      onClick={handleInstallUpdate}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      {isAR ? 'تثبيت وإعادة التشغيل' : 'Restart & Install'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setUpdateModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isAR ? 'تنزيل التحديث' : 'Get Update'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <DashboardTab
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                activeProject={activeProject}
                projects={workspace.projects}
                columns={columns}
                rows={rows}
                auditResults={auditResults}
                reliability={reliability}
                auditLog={auditLog}
                pinnedAnalyses={pinnedAnalyses}
                researcherName={session.displayName}
                avatar={activeAccount?.avatar || settings.avatar}
                avatarColor={activeAccount?.avatarColor || settings.avatarColor}
                userRole={currentUserRole}
                permissions={currentPermissions}
                onNavigateTab={setActiveTab}
                onSelectProject={(id) =>
                  setWorkspace((ws) => ({ ...ws, activeProjectId: id }))
                }
                onLoadSample={handleLoadSample}
              />
            )}

            {activeTab === 'projects' && (
              <ProjectsHubTab
                projects={workspace.projects}
                activeProject={activeProject}
                columns={columns}
                rows={rows}
                auditResults={auditResults}
                reliability={reliability}
                auditLog={auditLog}
                pinnedAnalyses={pinnedAnalyses}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canEditData={currentPermissions.canEditData}
                canExportData={currentPermissions.canExportData}
                researcherName={settings.researcherName}
                onSelectProject={(id) =>
                  setWorkspace((ws) => ({ ...ws, activeProjectId: id }))
                }
                onCreateProject={handleCreateProject}
                onDeleteProject={handleDeleteProject}
                onUpdateProject={handleUpdateProjectMeta}
                onRemovePinnedAnalysis={(id) => {
                  if (!requireEditPermission('Remove Pinned Analysis')) return;
                  updateActiveSnapshot((prev) => ({
                    ...prev,
                    pinnedAnalyses: prev.pinnedAnalyses.filter((p) => p.id !== id),
                  }));
                }}
                onExportBackupJson={handleExportBackupJson}
                onRestoreBackupJson={(f) => void handleRestoreBackupJson(f)}
                onPrintResultsPdf={handlePrintResultsPdf}
                onOpenAnalysisLab={() => setActiveTab('analysis')}
                onOpenDataGrid={() => setActiveTab('grid')}
                onNotify={notify}
              />
            )}

            {activeTab === 'grid' && (
              <DataGridTab
                columns={columns}
                rows={rows}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canEditData={currentPermissions.canEditData}
                canExportData={currentPermissions.canExportData}
                onSetDataset={handleSetDataset}
                onUpdateColumns={handleUpdateColumns}
                onUpdateCell={handleUpdateCell}
                onAddRow={handleAddRow}
                onAddColumn={handleAddColumn}
                onClearDataset={handleClearDataset}
                onLoadSample={handleLoadSample}
                onNotify={notify}
              />
            )}

            {activeTab === 'sample' && (
              <SampleSizeTab
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                onSendNToSimulator={(n) => {
                  setSimN(n);
                  setActiveTab('simulator');
                  notify(
                    isAR
                      ? `تم إرسال حجم العينة N = ${n} إلى محاكي البيانات.`
                      : `Transferred N = ${n} to Data Simulator.`,
                    'success'
                  );
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'simulator' && (
              <DataSimulatorTab
                simN={simN}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canEditData={currentPermissions.canEditData}
                onChangeSimN={setSimN}
                onGenerateDataset={(cols, simRows) => {
                  handleSetDataset(cols, simRows, {
                    module: 'Data Simulator',
                    action: isAR ? 'توليد بيانات محاكاة' : 'Generated Simulated Dataset',
                    details: `Simulated N=${simRows.length} cases across ${cols.length} variables.`,
                    bumpVersion: true,
                  });
                  setActiveTab('grid');
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'gform' && (
              <GoogleFormTab
                webhookUrl={ownerWebhookUrl}
                appsScriptProjectUrl={ownerAppsScriptUrl}
                canAccessPrivateLinks={canAccessPrivateLinks}
                ownerVaultUnlocked={ownerVaultUnlocked}
                onUnlockOwnerVault={(pass) => unlockOwnerVaultWithAccount(pass)}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                onOpenAppsScript={() => setActiveTab('apps_script')}
                onNotify={notify}
              />
            )}

            {activeTab === 'apps_script' && (
              <AppsScriptTab
                settings={settings}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canAccessPrivateLinks={canAccessPrivateLinks}
                ownerVaultUnlocked={ownerVaultUnlocked}
                ownerAppsScriptUrl={ownerAppsScriptUrl}
                ownerWebhookUrl={ownerWebhookUrl}
                onUnlockOwnerVault={(pass) => unlockOwnerVaultWithAccount(pass)}
                onOpenAdminVault={() => setActiveTab('admin')}
                onSaveSettings={handleSaveSettingsWithVault}
                onOpenFormBuilder={() => setActiveTab('gform')}
                onNotify={notify}
              />
            )}

            {activeTab === 'audit' && (
              <AuditCleaningTab
                columns={columns}
                rows={rows}
                auditResults={auditResults}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canEditData={currentPermissions.canEditData}
                canRunAnalysis={currentPermissions.canRunAnalysis}
                onSetAuditResults={(results) =>
                  updateActiveSnapshot((prev) => ({ ...prev, auditResults: results }))
                }
                onApplyCleanedRows={(cleanedRows, results, auditInfo) => {
                  if (!requireEditPermission('Apply Cleaned Dataset')) return;
                  updateActiveSnapshot((prev) => ({
                    ...prev,
                    rows: cleanedRows,
                    auditResults: results,
                  }));
                  if (auditInfo) {
                    appendAuditLog(
                      'Audit & Cleaning',
                      auditInfo.action,
                      auditInfo.details,
                      true,
                      cleanedRows.length
                    );
                  }
                }}
                onLogAudit={(mod, act, det, bump) => appendAuditLog(mod, act, det, bump)}
                onNotify={notify}
              />
            )}

            {activeTab === 'reliability' && (
              <ReliabilityTab
                columns={columns}
                rows={rows}
                reliability={reliability}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canRunAnalysis={currentPermissions.canRunAnalysis}
                onSetReliability={(sum) =>
                  updateActiveSnapshot((prev) => ({ ...prev, reliability: sum }))
                }
                onLogAudit={(mod, act, det, bump) => appendAuditLog(mod, act, det, bump)}
                onNotify={notify}
              />
            )}

            {activeTab === 'analysis' && (
              <StatisticalAnalysisTab
                columns={columns}
                rows={rows}
                auditResults={auditResults}
                datasetVersion={`v1.${activeProject.datasetVersion}`}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canEditData={currentPermissions.canEditData}
                canRunAnalysis={currentPermissions.canRunAnalysis}
                onPinAnalysis={(item) => {
                  if (!requireEditPermission('Pin Analysis Result')) return;
                  updateActiveSnapshot((prev) => ({
                    ...prev,
                    pinnedAnalyses: [item, ...prev.pinnedAnalyses],
                  }));
                  appendAuditLog(
                    'Statistical Analysis',
                    'Pinned Result',
                    `Pinned "${item.title}" to Chapter 4 Deliverables.`,
                    false
                  );
                }}
                onLogAudit={(mod, act, det, bump) => appendAuditLog(mod, act, det, bump)}
                onNotify={notify}
              />
            )}

            {activeTab === 'spss' && (
              <SpssSyntaxTab
                columns={columns}
                auditResults={auditResults}
                researcherName={settings.researcherName}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                objectives={studyObjectives || activeProject.researchQuestions}
                onChangeObjectives={setStudyObjectives}
                onNotify={notify}
              />
            )}

            {activeTab === 'apa' && (
              <ApaReporterTab
                columns={columns}
                rows={rows}
                auditResults={auditResults}
                reliability={reliability}
                pinnedAnalyses={pinnedAnalyses}
                projectMeta={activeProject}
                auditLog={auditLog}
                objectives={studyObjectives}
                uiLang={settings.uiLang}
                outputLang={settings.outputLang}
                canExportData={currentPermissions.canExportData}
                onPrintPdf={handlePrintResultsPdf}
                onNotify={notify}
              />
            )}

            {activeTab === 'admin' && canManageUsers && (
              <AdminManagerTab
                uiLang={settings.uiLang}
                currentAccount={activeAccount}
                currentUserRole={currentUserRole}
                currentPermissions={currentPermissions}
                accounts={accounts}
                securityLogs={securityLogs}
                ownerVault={ownerVault}
                ownerVaultUnlocked={ownerVaultUnlocked}
                onCreateUser={(acc) => setAccounts((prev) => [acc, ...prev])}
                onUpdateUser={(id, patch) =>
                  setAccounts((prev) =>
                    prev.map((a) => {
                      if (a.id !== id) return a;
                      if (a.role === 'owner' && currentUserRole !== 'owner') return a;
                      return { ...a, ...patch };
                    })
                  )
                }
                onDeleteUser={(id) =>
                  setAccounts((prev) =>
                    prev.filter((a) => !(a.id === id && a.role !== 'owner'))
                  )
                }
                onUnlockOwnerVault={(pass) => unlockOwnerVaultWithAccount(pass)}
                onLockOwnerVault={lockOwnerVault}
                onSaveOwnerVault={handleSaveOwnerVault}
                onClearSecurityLogs={() => setSecurityLogs([])}
                onLogSecurity={(action, status, target) => logSecurity(action, status, target)}
                onNotify={notify}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsAboutTab
                settings={{
                  ...settings,
                  appsScriptProjectUrl: ownerAppsScriptUrl,
                  webhookUrl: ownerWebhookUrl,
                }}
                currentVersion={currentVersion}
                activeAccount={activeAccount}
                canAccessPrivateLinks={canAccessPrivateLinks}
                ownerVaultUnlocked={ownerVaultUnlocked}
                onUnlockOwnerVault={(pass) => unlockOwnerVaultWithAccount(pass)}
                onUpdateOwnProfile={handleUpdateOwnProfile}
                onSaveSettings={handleSaveSettingsWithVault}
                onResetSettings={() => {
                  setSettings(DEFAULT_SETTINGS);
                  notify(
                    isAR ? 'تمت استعادة الإعدادات الافتراضية.' : 'Settings reset to defaults.',
                    'warning'
                  );
                }}
                onSignOut={handleSignOut}
                onOpenAppsScript={() => setActiveTab('apps_script')}
                onOpenAdminVault={canManageUsers ? () => setActiveTab('admin') : undefined}
                onOpenUpdates={handleOpenUpdateDialog}
                onNotify={notify}
              />
            )}
          </main>

          {/* Responsive Mobile & Android Bottom Navigation */}
          <nav
            aria-label={isAR ? 'التنقل السريع للهاتف' : 'Mobile quick navigation'}
            className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur dark:border-slate-800 dark:bg-[#111827]/95 lg:hidden"
          >
            {(
              [
                {
                  id: 'dashboard' as TabId,
                  labelEn: 'Home',
                  labelAr: 'الرئيسية',
                  icon: LayoutDashboard,
                },
                { id: 'grid' as TabId, labelEn: 'Data', labelAr: 'البيانات', icon: Table2 },
                { id: 'audit' as TabId, labelEn: 'Audit', labelAr: 'التدقيق', icon: CheckSquare },
                {
                  id: 'analysis' as TabId,
                  labelEn: 'Analyze',
                  labelAr: 'التحليل',
                  icon: Activity,
                },
              ] as const
            ).map((navItem) => {
              const Icon = navItem.icon;
              const active = activeTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{isAR ? navItem.labelAr : navItem.labelEn}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
              <span>{isAR ? 'المزيد' : 'More'}</span>
            </button>
          </nav>
        </div>

        <UpdateModal
          open={updateModalOpen}
          settings={settings}
          uiLang={settings.uiLang}
          outputLang={settings.outputLang}
          status={updaterStatus}
          currentVersion={currentVersion}
          onClose={() => setUpdateModalOpen(false)}
          onSaveRepo={(repo) => {
            setSettings((prev) => ({ ...prev, githubRepo: repo }));
            notify(isAR ? 'تم حفظ رابط مستودع GitHub.' : 'GitHub repository saved.', 'success');
          }}
          onUpdatePrefs={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onCheckNow={(repo) => void handleCheckGitHubUpdates(repo, false)}
          onDownloadUpdate={() => void handleDownloadUpdate()}
          onInstallUpdate={handleInstallUpdate}
        />

        {/* Quick Command Palette & Project Switcher (Ctrl+K) */}
        {commandOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-20 backdrop-blur-xs dark:bg-black/70"
            onClick={() => setCommandOpen(false)}
          >
            <div
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={commandQuery}
                  onChange={(e) => setCommandQuery(e.target.value)}
                  placeholder={
                    isAR
                      ? 'ابحث عن قسم أو مشروع للانتقال السريع...'
                      : 'Search modules or projects to jump...'
                  }
                  className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setCommandOpen(false)}
                  className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  ESC
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto p-2 space-y-3">
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {isAR ? 'الأقسام والوحدات' : 'Studio Modules'}
                  </div>
                  <div className="space-y-0.5">
                    {visibleNavItems
                      .filter((item) => {
                        const q = commandQuery.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          item.labelEn.toLowerCase().includes(q) ||
                          item.labelAr.toLowerCase().includes(q)
                        );
                      })
                      .map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeTab;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(item.id);
                              setCommandOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span>{isAR ? item.labelAr : item.labelEn}</span>
                            </span>
                            {active && (
                              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                {isAR ? 'نشط' : 'Active'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {workspace.projects.length > 0 && (
                  <div>
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {isAR ? 'المشاريع البحثية' : 'Research Projects'}
                    </div>
                    <div className="space-y-0.5">
                      {workspace.projects
                        .filter((p) => {
                          const q = commandQuery.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            p.title.toLowerCase().includes(q) ||
                            p.domain.toLowerCase().includes(q)
                          );
                        })
                        .map((proj) => {
                          const isCurrent = proj.id === activeProject.id;
                          return (
                            <button
                              key={proj.id}
                              type="button"
                              onClick={() => {
                                setWorkspace((ws) => ({ ...ws, activeProjectId: proj.id }));
                                setCommandOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-medium transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{proj.title}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                v1.{proj.datasetVersion}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <OfflineIndicator uiLang={settings.uiLang} />

        {/* Toast Notifications */}
        <div
          className={`fixed bottom-20 z-50 flex max-w-sm flex-col gap-2 lg:bottom-5 ${
            isAR ? 'left-5' : 'right-5'
          }`}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
                t.type === 'success'
                  ? 'border-emerald-300 bg-white text-emerald-700 dark:border-emerald-500/40 dark:bg-[#111827] dark:text-emerald-300'
                  : t.type === 'error'
                    ? 'border-rose-300 bg-white text-rose-700 dark:border-rose-500/40 dark:bg-[#111827] dark:text-rose-300'
                    : t.type === 'warning'
                      ? 'border-amber-300 bg-white text-amber-800 dark:border-amber-500/40 dark:bg-[#111827] dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-slate-400 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Print-to-PDF Formatted Academic Sheet (Results_Final.pdf) obeying outputLang */}
      <div
        dir={isOutputAR ? 'rtl' : 'ltr'}
        className={`print-report-sheet ${isOutputAR ? 'font-ar text-right' : 'text-left'}`}
      >
        <div className="mb-4 border-b border-slate-300 pb-3">
          <div className="text-xs font-semibold text-slate-500">
            {BRAND_NAME_EN} | Statistical Analysis Edition · {activeProject.title} (v1.
            {activeProject.datasetVersion})
          </div>
          <div className="text-xs text-slate-500">
            {isOutputAR ? 'الباحث:' : 'Researcher:'} {settings.researcherName} ·{' '}
            {new Date().toISOString().slice(0, 10)}
          </div>
        </div>
        <PrintableReportBody text={printReportText} />
      </div>
    </>
  );
}

const PrintableReportBody: React.FC<{ text: string }> = ({ text }) => {
  if (!text.trim()) return null;
  const blocks: React.ReactNode[] = [];
  const lines = text.split(/\r?\n/);
  let tableBuf: string[] = [];

  const flushTbl = (keyPrefix: string) => {
    if (!tableBuf.length) return;
    const headerCells = tableBuf[0].split('|').map((c) => c.trim());
    const bodyRows = tableBuf.slice(1).map((r) => r.split('|').map((c) => c.trim()));
    blocks.push(
      <table key={`${keyPrefix}_tbl`}>
        <thead>
          <tr>
            {headerCells.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
    tableBuf = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (line.includes('|') && line.split('|').length >= 2) {
      if (!/^[\|\s\-:]+$/.test(line)) tableBuf.push(line);
      return;
    }
    flushTbl(`b_${idx}`);
    if (!line) {
      blocks.push(<div key={`sp_${idx}`} className="h-2" />);
      return;
    }
    const isTitle = idx === 0;
    const isSub =
      /^(Chapter|Table\s+\d+|جدول\s+\d+|Sample|Descriptive|Scale|Inferential|Additional|Study|خصائص|الإحصاءات|ثبات|النتائج|الدراسة)/i.test(
        line
      );
    blocks.push(
      <p
        key={`p_${idx}`}
        className={
          isTitle
            ? 'mb-3 text-center text-lg font-bold'
            : isSub
              ? 'mt-3 mb-1 text-sm font-bold'
              : 'mb-1.5 text-xs leading-relaxed'
        }
      >
        {line.replace(/\*\*/g, '')}
      </p>
    );
  });
  flushTbl('end');
  return <>{blocks}</>;
};
