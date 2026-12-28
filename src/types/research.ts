export type OutputLang = 'EN' | 'AR';
export type ThemeMode = 'light' | 'dark';

export type TabId =
  | 'grid'
  | 'sample'
  | 'simulator'
  | 'gform'
  | 'apps_script'
  | 'audit'
  | 'reliability'
  | 'spss'
  | 'apa'
  | 'settings';

export type ColumnType = 'numeric' | 'string';

export interface DataColumn {
  name: string;
  type: ColumnType;
}

export type DataCell = string | number;
export type DataRow = Record<string, DataCell>;

export interface AuditResultRow {
  name: string;
  validN: number;
  missingCount: number;
  missingPct: string;
  outliers: number;
  bounds: string;
  wStat: string;
  pValue: string;
  classification:
    | 'Parametric (Normal)'
    | 'Non-Parametric (Non-Normal)'
    | 'Categorical / Text'
    | 'Insufficient N';
}

export interface ReliabilityItemRow {
  name: string;
  n: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  correctedItemTotalR: number;
  alphaIfDeleted: string;
}

export interface ReliabilitySummary {
  alpha: number;
  rating: string;
  k: number;
  n: number;
  compositeMean: number;
  compositeSD: number;
  items: ReliabilityItemRow[];
}

export type StudyDesignType = 'single' | 'two_groups' | 'repeated' | 'mixed';

export type SimVariableDef =
  | { id: string; type: 'categorical'; name: string; categories: string }
  | { id: string; type: 'continuous'; name: string; mean: number; sd: number; shift: number }
  | {
      id: string;
      type: 'likert';
      name: string;
      items: number;
      min: number;
      max: number;
      mean: number;
      sd: number;
      shift: number;
    };

export interface StudioSettings {
  researcherName: string;
  outputLang: OutputLang;
  theme: ThemeMode;
  webhookUrl: string;
  appsScriptProjectUrl: string;
  githubRepo: string;
  updateUrl: string;
}

export const APP_VERSION = '1.0.0';
export const DEFAULT_GITHUB_REPO = 'Mo-alfaed/ai-research-spss-studio';

export interface UpdaterStatusPayload {
  state: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  releaseNotes?: string;
  percent?: number;
  message?: string;
  releaseUrl?: string;
  downloadUrl?: string;
}

export interface StudioUpdaterBridge {
  isDesktop: boolean;
  getVersion: () => Promise<string>;
  checkForUpdates: (githubRepo?: string) => Promise<{
    ok: boolean;
    reason?: string;
    message?: string;
    currentVersion?: string;
    latestVersion?: string;
  }>;
  downloadUpdate: () => Promise<{ ok: boolean; message?: string }>;
  quitAndInstall: () => Promise<{ ok: boolean }>;
  onStatus: (callback: (payload: UpdaterStatusPayload) => void) => () => void;
}

declare global {
  interface Window {
    studioUpdater?: StudioUpdaterBridge;
  }
}

export interface ParsedFormQuestion {
  title: string;
  type: 'MULTIPLE_CHOICE' | 'LINEAR_SCALE' | 'TEXT';
  required: boolean;
  choices?: string[];
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
}

export interface ParsedFormSchema {
  title: string;
  description: string;
  questions: ParsedFormQuestion[];
}

export const DEFAULT_APPS_SCRIPT_PROJECT_URL =
  'https://script.google.com/home/projects/1z_eR5P9zrTkoobH1hYjJCiwNfbpFxdheuZHdSJ_LMcIozZz9pxQ9hOzZ/edit';

export const GOOGLE_APPS_SCRIPT_CODE = `function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var form = FormApp.create(payload.title || 'AI Research Survey');
    if (payload.description) form.setDescription(payload.description);

    (payload.questions || []).forEach(function(q) {
      var type = (q.type || 'TEXT').toUpperCase();
      if (type === 'MULTIPLE_CHOICE') {
        var mc = form.addMultipleChoiceItem().setTitle(q.title);
        mc.setChoiceValues(q.choices && q.choices.length ? q.choices : ['Option 1', 'Option 2']);
        mc.setRequired(!!q.required);
      } else if (type === 'LINEAR_SCALE') {
        var sc = form.addScaleItem().setTitle(q.title);
        sc.setBounds(q.min || 1, q.max || 5);
        if (q.minLabel || q.maxLabel) {
          sc.setLabels(q.minLabel || 'Strongly Disagree', q.maxLabel || 'Strongly Agree');
        }
        sc.setRequired(!!q.required);
      } else {
        form.addTextItem().setTitle(q.title).setRequired(!!q.required);
      }
    });

    return ContentService.createTextOutput(JSON.stringify({
      status: 'ok',
      editUrl: form.getEditUrl(),
      publishedUrl: form.getPublishedUrl()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}`;
