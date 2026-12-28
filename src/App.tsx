import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calculator,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code2,
  Columns3,
  ExternalLink,
  FileText,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  AuditResultRow,
  DataCell,
  DataColumn,
  DataRow,
  DEFAULT_APPS_SCRIPT_PROJECT_URL,
  DEFAULT_GITHUB_REPO,
  OutputLang,
  ReliabilitySummary,
  StudioSettings,
  TabId,
  ThemeMode,
  UpdaterStatusPayload,
} from './types/research';
import { buildSampleDemoDataset, inferColumnTypes } from './utils/datasetHelpers';
import { DataGridTab } from './components/DataGridTab';
import { SampleSizeTab } from './components/SampleSizeTab';
import { DataSimulatorTab } from './components/DataSimulatorTab';
import { GoogleFormTab } from './components/GoogleFormTab';
import { AppsScriptTab } from './components/AppsScriptTab';
import { AuditCleaningTab } from './components/AuditCleaningTab';
import { ReliabilityTab } from './components/ReliabilityTab';
import { SpssSyntaxTab } from './components/SpssSyntaxTab';
import { ApaReporterTab } from './components/ApaReporterTab';
import { SettingsAboutTab } from './components/SettingsAboutTab';
import { UpdateModal } from './components/UpdateModal';

const SETTINGS_STORAGE_KEY = 'ai_research_spss_studio_settings_v1';

const DEFAULT_SETTINGS: StudioSettings = {
  researcherName: 'Mohammed Al-Faed',
  outputLang: 'EN',
  theme: 'light',
  webhookUrl: '',
  appsScriptProjectUrl: DEFAULT_APPS_SCRIPT_PROJECT_URL,
  githubRepo: DEFAULT_GITHUB_REPO,
  updateUrl: '',
};

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

type NavGroupKey = 'Workspace' | 'Analysis' | 'Integrations';

interface NavItemDef {
  id: TabId;
  labelEn: string;
  labelAr: string;
  group: NavGroupKey;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  activeBg: string;
  activeText: string;
}

const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'grid',
    labelEn: 'Data Grid',
    labelAr: 'جدول البيانات',
    group: 'Workspace',
    icon: Table2,
    iconBg: 'bg-sky-100 dark:bg-sky-500/15',
    iconColor: 'text-sky-600 dark:text-sky-400',
    activeBg: 'bg-sky-50 border-sky-200 dark:bg-sky-500/15 dark:border-sky-500/35',
    activeText: 'text-sky-700 dark:text-sky-300',
  },
  {
    id: 'sample',
    labelEn: 'Sample Size Calc',
    labelAr: 'حاسبة حجم العينة',
    group: 'Workspace',
    icon: Calculator,
    iconBg: 'bg-blue-100 dark:bg-blue-500/15',
    iconColor: 'text-blue-600 dark:text-blue-400',
    activeBg: 'bg-blue-50 border-blue-200 dark:bg-blue-500/15 dark:border-blue-500/35',
    activeText: 'text-blue-700 dark:text-blue-300',
  },
  {
    id: 'simulator',
    labelEn: 'Data Simulator',
    labelAr: 'محاكي البيانات',
    group: 'Workspace',
    icon: Sparkles,
    iconBg: 'bg-violet-100 dark:bg-violet-500/15',
    iconColor: 'text-violet-600 dark:text-violet-400',
    activeBg: 'bg-violet-50 border-violet-200 dark:bg-violet-500/15 dark:border-violet-500/35',
    activeText: 'text-violet-700 dark:text-violet-300',
  },
  {
    id: 'audit',
    labelEn: 'Audit & Cleaning',
    labelAr: 'التدقيق والتنظيف',
    group: 'Analysis',
    icon: CheckSquare,
    iconBg: 'bg-amber-100 dark:bg-amber-500/15',
    iconColor: 'text-amber-600 dark:text-amber-400',
    activeBg: 'bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:border-amber-500/35',
    activeText: 'text-amber-800 dark:text-amber-300',
  },
  {
    id: 'reliability',
    labelEn: 'Reliability & Stats',
    labelAr: 'الثبات والوصفي',
    group: 'Analysis',
    icon: BarChart3,
    iconBg: 'bg-cyan-100 dark:bg-cyan-500/15',
    iconColor: 'text-cyan-600 dark:text-cyan-400',
    activeBg: 'bg-cyan-50 border-cyan-200 dark:bg-cyan-500/15 dark:border-cyan-500/35',
    activeText: 'text-cyan-800 dark:text-cyan-300',
  },
  {
    id: 'spss',
    labelEn: 'SPSS Syntax Studio',
    labelAr: 'أوامر SPSS',
    group: 'Analysis',
    icon: Code2,
    iconBg: 'bg-indigo-100 dark:bg-indigo-500/15',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
    activeBg: 'bg-indigo-50 border-indigo-200 dark:bg-indigo-500/15 dark:border-indigo-500/35',
    activeText: 'text-indigo-700 dark:text-indigo-300',
  },
  {
    id: 'apa',
    labelEn: 'APA 7th Reporter',
    labelAr: 'تقرير النتائج APA 7',
    group: 'Analysis',
    icon: BookOpen,
    iconBg: 'bg-rose-100 dark:bg-rose-500/15',
    iconColor: 'text-rose-600 dark:text-rose-400',
    activeBg: 'bg-rose-50 border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/35',
    activeText: 'text-rose-700 dark:text-rose-300',
  },
  {
    id: 'gform',
    labelEn: 'Google Form Builder',
    labelAr: 'منشئ نماذج Google',
    group: 'Integrations',
    icon: FileText,
    iconBg: 'bg-emerald-100 dark:bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    activeBg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/35',
    activeText: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'apps_script',
    labelEn: 'Apps Script Hub',
    labelAr: 'مركز Apps Script',
    group: 'Integrations',
    icon: Workflow,
    iconBg: 'bg-teal-100 dark:bg-teal-500/15',
    iconColor: 'text-teal-600 dark:text-teal-400',
    activeBg: 'bg-teal-50 border-teal-200 dark:bg-teal-500/15 dark:border-teal-500/35',
    activeText: 'text-teal-700 dark:text-teal-300',
  },
  {
    id: 'settings',
    labelEn: 'Settings & About',
    labelAr: 'الإعدادات وحول البرنامج',
    group: 'Integrations',
    icon: Settings,
    iconBg: 'bg-slate-200 dark:bg-slate-500/15',
    iconColor: 'text-slate-600 dark:text-slate-300',
    activeBg: 'bg-slate-100 border-slate-300 dark:bg-slate-500/15 dark:border-slate-500/35',
    activeText: 'text-slate-900 dark:text-slate-200',
  },
];

const NAV_GROUPS: { key: NavGroupKey; labelEn: string; labelAr: string }[] = [
  { key: 'Workspace', labelEn: 'Workspace', labelAr: 'مساحة العمل' },
  { key: 'Analysis', labelEn: 'Analysis', labelAr: 'التحليل الإحصائي' },
  { key: 'Integrations', labelEn: 'Integrations', labelAr: 'الربط والإعدادات' },
];

interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('grid');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<StudioSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
          appsScriptProjectUrl:
            parsed.appsScriptProjectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL,
          githubRepo: parsed.githubRepo || DEFAULT_GITHUB_REPO,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const isAR = settings.outputLang === 'AR';
  const isDark = settings.theme === 'dark';

  const [columns, setColumns] = useState<DataColumn[]>([]);
  const [rows, setRows] = useState<DataRow[]>([]);
  const [auditResults, setAuditResults] = useState<AuditResultRow[]>([]);
  const [reliability, setReliability] = useState<ReliabilitySummary | null>(null);
  const [simN, setSimN] = useState<number>(150);
  const [studyObjectives, setStudyObjectives] = useState<string>('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [currentVersion, setCurrentVersion] = useState(APP_VERSION);
  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatusPayload>({ state: 'idle' });

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Sync theme class and language direction globally
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    root.dir = isAR ? 'rtl' : 'ltr';
    root.lang = isAR ? 'ar' : 'en';
  }, [settings.theme, isAR]);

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
          settings.outputLang === 'AR'
            ? `يتوفر تحديث جديد: v${payload.version}`
            : `New update available: v${payload.version}`,
          'info'
        );
      } else if (payload.state === 'downloaded' && payload.version) {
        notify(
          settings.outputLang === 'AR'
            ? `تم تنزيل التحديث v${payload.version} وجاهز للتثبيت.`
            : `Update v${payload.version} downloaded and ready to install.`,
          'success'
        );
      }
    });
  }, [settings.outputLang]);

  const notify = (
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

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

  const handleSetDataset = (nextCols: DataColumn[], nextRows: DataRow[]) => {
    setColumns(inferColumnTypes(nextCols, nextRows));
    setRows(nextRows);
    setAuditResults([]);
    setReliability(null);
  };

  const handleUpdateCell = (rowIndex: number, colName: string, value: DataCell) => {
    setRows((prev) => {
      const copy = prev.slice();
      copy[rowIndex] = { ...copy[rowIndex], [colName]: value };
      setColumns((currCols) => inferColumnTypes(currCols, copy));
      return copy;
    });
  };

  const handleAddRow = () => {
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
    setRows((prev) => [...prev, blank]);
  };

  const handleAddColumn = (name: string) => {
    setColumns((prev) => [...prev, { name, type: 'string' }]);
    setRows((prev) => prev.map((r) => ({ ...r, [name]: '' })));
    notify(isAR ? `تمت إضافة المتغير "${name}".` : `Added variable "${name}".`, 'success');
  };

  const handleClearDataset = () => {
    setColumns([]);
    setRows([]);
    setAuditResults([]);
    setReliability(null);
    notify(isAR ? 'تم مسح مساحة العمل.' : 'Workspace cleared.', 'warning');
  };

  const handleLoadSample = () => {
    const demo = buildSampleDemoDataset();
    handleSetDataset(demo.columns, demo.rows);
    notify(
      isAR
        ? 'تم تحميل بيانات تجريبية (N=120 مع قيم مفقودة ومتطرفة لاختبار مختبر التدقيق).'
        : 'Loaded demo study dataset (N=120, with intentional missing cells and outliers for Audit Lab testing).',
      'success'
    );
  };

  const setOutputLang = (lang: OutputLang) => {
    setSettings((prev) => ({ ...prev, outputLang: lang }));
    notify(
      lang === 'AR'
        ? 'تم تغيير اللغة إلى العربية.'
        : 'Language switched to English.',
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

  const handleCheckGitHubUpdates = async (repoInput?: string) => {
    const repo = (repoInput ?? settings.githubRepo)
      .trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\/+$/, '');

    if (!repo) {
      setUpdaterStatus({
        state: 'error',
        message: isAR
          ? 'أدخل رابط مستودع GitHub أولاً (مثال: username/ai-research-spss-studio).'
          : 'Enter your GitHub repository first (e.g. username/ai-research-spss-studio).',
      });
      return;
    }

    setUpdaterStatus({ state: 'checking' });

    // 1. Prefer native Electron auto-updater when installed as Setup .exe
    const bridge = window.studioUpdater;
    if (bridge?.isDesktop) {
      try {
        const res = await bridge.checkForUpdates(repo);
        if (res.ok) {
          return;
        }
        // If electron-updater isn't installed or app isn't packaged, fall back to GitHub Releases API
        if (res.reason !== 'missing-package' && res.reason !== 'not-packaged') {
          setUpdaterStatus({ state: 'error', message: res.message || 'Update check failed.' });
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
        setUpdaterStatus({ state: 'error', message: data.error || 'GitHub Releases check failed.' });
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
      } else {
        setUpdaterStatus({ state: 'not-available', version: latest || currentVersion });
      }
    } catch (err) {
      setUpdaterStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Unable to reach GitHub Releases.',
      });
    }
  };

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
      void handleCheckGitHubUpdates(settings.githubRepo);
    }
  };

  const CollapseIcon = sidebarCollapsed
    ? isAR
      ? ChevronLeft
      : ChevronRight
    : isAR
      ? ChevronRight
      : ChevronLeft;

  return (
    <div
      dir={isAR ? 'rtl' : 'ltr'}
      className={`flex h-screen w-screen overflow-hidden bg-[#f4f6f9] text-slate-900 dark:bg-[#0d1117] dark:text-[#f0f6fc] ${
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
        className={`fixed inset-y-0 start-0 z-40 flex flex-col border-e border-slate-200 bg-white shadow-sm transition-all duration-200 dark:border-[#30363d] dark:bg-[#161b22] dark:shadow-none lg:static ${
          sidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-[270px]'
        } ${
          mobileMenuOpen
            ? 'w-[270px] translate-x-0'
            : isAR
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-[74px] items-center gap-3 border-b border-slate-200 px-4 dark:border-[#30363d]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1f6feb] to-[#0ea5e9] text-white shadow-sm">
            <BarChart3 className="h-5 w-5" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-[#f0f6fc]">
                {isAR ? 'استوديو البحث وSPSS' : 'AI Research & SPSS Studio'}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-[#8b949e]">
                {isAR ? 'إعداد: محمد الفائد' : 'By Mohammed Al-Faed'}
              </div>
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group.key);
            return (
              <div key={group.key} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-[#6e7681]">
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
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-start text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                      } ${
                        active
                          ? `${item.activeBg} ${item.activeText}`
                          : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#8b949e] dark:hover:bg-[#21262d] dark:hover:text-[#f0f6fc]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                          active ? item.iconBg : 'bg-slate-100 dark:bg-[#0d1117]'
                        } ${item.iconColor}`}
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

        {/* Sidebar Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-3 dark:border-[#30363d]">
          {!sidebarCollapsed && (
            <span className="truncate text-xs text-slate-500 dark:text-[#6e7681]">
              {isAR ? 'النسخة الشخصية' : 'Personal Edition'}
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={isAR ? 'طي أو توسيع القائمة' : 'Toggle sidebar'}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#8b949e] dark:hover:text-[#f0f6fc] lg:inline-flex cursor-pointer"
          >
            <CollapseIcon className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top KPI Header Bar */}
        <header className="flex min-h-[74px] flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2.5 dark:border-[#30363d] dark:bg-[#161b22]">
          <div className="flex items-center gap-3 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={isAR ? 'فتح القائمة الجانبية' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="flex min-w-[140px] items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                <Users className="h-4 w-4" />
              </span>
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-[#8b949e]">
                  {isAR ? 'حجم العينة (N)' : 'Sample Size (N)'}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#f0f6fc]">
                  {kpis.n.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex min-w-[140px] items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
                <Columns3 className="h-4 w-4" />
              </span>
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-[#8b949e]">
                  {isAR ? 'إجمالي المتغيرات' : 'Total Variables'}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#f0f6fc]">
                  {kpis.v.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex min-w-[155px] items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-[#8b949e]">
                  {isAR ? 'اكتمال البيانات' : 'Data Completeness'}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {kpis.completeness}%
                </div>
              </div>
            </div>

            <div className="flex min-w-[175px] items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <UserCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-[#8b949e]">
                  {isAR ? 'الباحث النشط' : 'Active Researcher'}
                </div>
                <div className="max-w-[175px] truncate text-sm font-semibold text-slate-900 dark:text-[#f0f6fc]">
                  {settings.researcherName}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={settings.appsScriptProjectUrl || DEFAULT_APPS_SCRIPT_PROJECT_URL}
              target="_blank"
              rel="noopener noreferrer"
              title={isAR ? 'فتح مشروع Google Apps Script' : 'Open Google Apps Script Project'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-100 dark:border-teal-500/35 dark:bg-teal-500/10 dark:text-teal-300 dark:hover:bg-teal-500/20 whitespace-nowrap"
            >
              <Workflow className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Apps Script</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={handleOpenUpdateDialog}
              title={isAR ? 'التحقق من التحديثات (GitHub Releases)' : 'Check for Updates (GitHub Releases)'}
              aria-label={isAR ? 'التحديثات' : 'Check for updates'}
              className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                updaterStatus.state === 'available' || updaterStatus.state === 'downloaded'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:hover:bg-[#21262d]'
              }`}
            >
              <RefreshCw
                className={`h-4 w-4 ${updaterStatus.state === 'checking' ? 'animate-spin' : ''}`}
              />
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-[#f0f6fc] dark:hover:bg-[#21262d] cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[#30363d] dark:bg-[#0d1117]">
              <button
                type="button"
                onClick={() => setOutputLang('EN')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.outputLang === 'EN'
                    ? 'bg-[#1f6feb] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#8b949e] dark:hover:text-[#f0f6fc]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setOutputLang('AR')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.outputLang === 'AR'
                    ? 'bg-[#1f6feb] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#8b949e] dark:hover:text-[#f0f6fc]'
                }`}
              >
                العربية
              </button>
            </div>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 overflow-y-auto bg-[#f4f6f9] p-5 dark:bg-gradient-to-b dark:from-[#0d1117] dark:to-[#0a0e14] lg:p-6">
          {activeTab === 'grid' && (
            <DataGridTab
              columns={columns}
              rows={rows}
              outputLang={settings.outputLang}
              onSetDataset={handleSetDataset}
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
              outputLang={settings.outputLang}
              onChangeSimN={setSimN}
              onGenerateDataset={(cols, simRows) => {
                handleSetDataset(cols, simRows);
                setActiveTab('grid');
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'gform' && (
            <GoogleFormTab
              webhookUrl={settings.webhookUrl}
              appsScriptProjectUrl={settings.appsScriptProjectUrl}
              outputLang={settings.outputLang}
              onOpenAppsScript={() => setActiveTab('apps_script')}
              onNotify={notify}
            />
          )}

          {activeTab === 'apps_script' && (
            <AppsScriptTab
              settings={settings}
              outputLang={settings.outputLang}
              onSaveSettings={(next) => setSettings(next)}
              onOpenFormBuilder={() => setActiveTab('gform')}
              onNotify={notify}
            />
          )}

          {activeTab === 'audit' && (
            <AuditCleaningTab
              columns={columns}
              rows={rows}
              auditResults={auditResults}
              outputLang={settings.outputLang}
              onSetAuditResults={setAuditResults}
              onApplyCleanedRows={(cleanedRows, results) => {
                setRows(cleanedRows);
                setAuditResults(results);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'reliability' && (
            <ReliabilityTab
              columns={columns}
              rows={rows}
              reliability={reliability}
              outputLang={settings.outputLang}
              onSetReliability={setReliability}
              onNotify={notify}
            />
          )}

          {activeTab === 'spss' && (
            <SpssSyntaxTab
              columns={columns}
              auditResults={auditResults}
              researcherName={settings.researcherName}
              outputLang={settings.outputLang}
              objectives={studyObjectives}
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
              objectives={studyObjectives}
              outputLang={settings.outputLang}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsAboutTab
              settings={settings}
              currentVersion={currentVersion}
              onSaveSettings={(next) => setSettings(next)}
              onResetSettings={() => {
                setSettings(DEFAULT_SETTINGS);
                notify(
                  isAR ? 'تمت استعادة الإعدادات الافتراضية.' : 'Settings reset to defaults.',
                  'warning'
                );
              }}
              onOpenAppsScript={() => setActiveTab('apps_script')}
              onOpenUpdates={handleOpenUpdateDialog}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <UpdateModal
        open={updateModalOpen}
        settings={settings}
        outputLang={settings.outputLang}
        status={updaterStatus}
        currentVersion={currentVersion}
        onClose={() => setUpdateModalOpen(false)}
        onSaveRepo={(repo) => {
          setSettings((prev) => ({ ...prev, githubRepo: repo }));
          notify(
            isAR ? 'تم حفظ رابط مستودع GitHub.' : 'GitHub repository saved.',
            'success'
          );
        }}
        onCheckNow={(repo) => void handleCheckGitHubUpdates(repo)}
        onDownloadUpdate={() => void handleDownloadUpdate()}
        onInstallUpdate={handleInstallUpdate}
      />

      {/* Toast Notifications */}
      <div
        className={`fixed bottom-5 z-50 flex max-w-sm flex-col gap-2 ${
          isAR ? 'left-5' : 'right-5'
        }`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
              t.type === 'success'
                ? 'border-emerald-300 bg-white text-emerald-700 dark:border-[#238636] dark:bg-[#161b22] dark:text-[#56d364]'
                : t.type === 'error'
                  ? 'border-rose-300 bg-white text-rose-700 dark:border-[#f85149] dark:bg-[#161b22] dark:text-[#ff7b72]'
                  : t.type === 'warning'
                    ? 'border-amber-300 bg-white text-amber-800 dark:border-[#d29922] dark:bg-[#161b22] dark:text-[#e3b341]'
                    : 'border-slate-200 bg-white text-slate-800 dark:border-[#30363d] dark:bg-[#1c2128] dark:text-[#f0f6fc]'
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-slate-400 hover:text-slate-700 dark:text-[#8b949e] dark:hover:text-[#f0f6fc] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
