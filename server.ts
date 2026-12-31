import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

// Server-side in-memory HMAC session secret (never written to client or .env.example)
const SESSION_SIGNING_KEY = crypto.randomBytes(32);

interface ServerOwnerRecord {
  ownerEmail: string;
  salt: string;
  hash: string;
}

let claimedOwnerRecord: ServerOwnerRecord | null = null;
let serverOwnerVault: {
  appsScriptProjectUrl: string;
  webhookUrl: string;
  privateLinks: Array<{ id: string; label: string; url: string; category: string; addedAt: string }>;
} = {
  appsScriptProjectUrl: '',
  webhookUrl: '',
  privateLinks: [],
};

function hashScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createOwnerToken(ownerEmail: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email: ownerEmail, role: 'owner', exp: Date.now() + 12 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyOwnerToken(authHeader?: string): { email: string; role: string } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      role: string;
      exp: number;
    };
    if (parsed.exp < Date.now() || parsed.role !== 'owner') return null;
    return { email: parsed.email, role: parsed.role };
  } catch {
    return null;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isAllowedGoogleScriptUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // Owner Security & Private Vault Routes
  app.get('/api/owner/status', (_req, res) => {
    const envPass = process.env.ADMIN_OWNER_PASSCODE?.trim();
    res.json({
      configured: Boolean(envPass || claimedOwnerRecord),
      mode: envPass ? 'env' : claimedOwnerRecord ? 'claimed' : 'unclaimed',
    });
  });

  app.post('/api/owner/claim', (req, res) => {
    const envPass = process.env.ADMIN_OWNER_PASSCODE?.trim();
    if (envPass || claimedOwnerRecord) {
      res.status(409).json({ error: 'Owner passcode is already configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const ownerEmail =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().toLowerCase()
        : 'alfaed.mocha@gmail.com';
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Owner passcode must be at least 6 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedOwnerRecord = {
      ownerEmail,
      salt,
      hash: hashScrypt(passcode, salt),
    };
    res.json({ ok: true, token: createOwnerToken(ownerEmail) });
  });

  app.post('/api/owner/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'alfaed.mocha@gmail.com';
    const envPass = process.env.ADMIN_OWNER_PASSCODE?.trim();
    if (envPass) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPass);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid owner credentials.' });
        return;
      }
      res.json({ ok: true, token: createOwnerToken(email) });
      return;
    }
    if (!claimedOwnerRecord) {
      res.status(404).json({ error: 'Owner account not claimed yet.' });
      return;
    }
    const candidateHash = hashScrypt(passcode, claimedOwnerRecord.salt);
    if (!constantTimeEqualHex(candidateHash, claimedOwnerRecord.hash)) {
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }
    res.json({ ok: true, token: createOwnerToken(claimedOwnerRecord.ownerEmail) });
  });

  app.get('/api/owner/vault', (req, res) => {
    const verified = verifyOwnerToken(req.headers.authorization);
    if (!verified) {
      res.status(403).json({ error: 'Owner authentication required.' });
      return;
    }
    res.json(serverOwnerVault);
  });

  app.post('/api/owner/vault', (req, res) => {
    const verified = verifyOwnerToken(req.headers.authorization);
    if (!verified) {
      res.status(403).json({ error: 'Owner authentication required.' });
      return;
    }
    const body = req.body ?? {};
    const appsScriptProjectUrl =
      typeof body.appsScriptProjectUrl === 'string' ? body.appsScriptProjectUrl.trim() : '';
    const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    const privateLinks = Array.isArray(body.privateLinks) ? body.privateLinks : [];
    serverOwnerVault = {
      appsScriptProjectUrl,
      webhookUrl,
      privateLinks: privateLinks.slice(0, 50),
    };
    res.json({ ok: true });
  });

  // 1. Parse Questionnaire into Google Form JSON Schema
  app.post('/api/gemini/parse-form', async (req, res) => {
    try {
      const { title, description, rawText } = req.body ?? {};
      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        res.status(400).json({ error: 'Questionnaire text is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Parse the following academic research questionnaire into structured questions compatible with Google Forms.\n\nTitle: ${String(title || 'Academic Research Survey')}\nDescription: ${String(description || '')}\n\nQuestionnaire:\n${rawText.slice(0, 24000)}`,
        config: {
          systemInstruction:
            'You are an expert survey methodologist. Convert raw questionnaire text (in English or Arabic) into structured Google Form JSON. Preserve the original question language. Use MULTIPLE_CHOICE for categorical items with options, LINEAR_SCALE for Likert or numeric rating items (usually min 1, max 5 or 7 with minLabel/maxLabel), and TEXT for open-ended or numeric input fields.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    type: {
                      type: Type.STRING,
                      enum: ['MULTIPLE_CHOICE', 'LINEAR_SCALE', 'TEXT'],
                    },
                    required: { type: Type.BOOLEAN },
                    choices: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    min: { type: Type.INTEGER },
                    max: { type: Type.INTEGER },
                    minLabel: { type: Type.STRING },
                    maxLabel: { type: Type.STRING },
                  },
                  required: ['title', 'type', 'required'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to parse questionnaire.';
      res.status(500).json({ error: message });
    }
  });

  // 2. Generate Statistical Analysis Plan & Executable SPSS Syntax
  app.post('/api/gemini/spss-syntax', async (req, res) => {
    try {
      const { objectives, theory, variables, normalityAudit, outputLang } = req.body ?? {};
      if ((!objectives || !String(objectives).trim()) && (!theory || !String(theory).trim())) {
        res.status(400).json({ error: 'Provide Study Objectives/Hypotheses or Theoretical Framework.' });
        return;
      }

      const ai = getGeminiClient();
      const langNote =
        outputLang === 'AR'
          ? 'Write comment explanations (* ...) in clear Formal Arabic alongside standard English IBM SPSS commands.'
          : 'Write comment explanations (* ...) in clear Academic English.';

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generate a tailored statistical analysis plan and executable IBM SPSS Syntax (.sps) for this study.

Dataset Variables:
${String(variables || 'No dataset loaded yet')}

Shapiro-Wilk Normality Audit Results:
${String(normalityAudit || 'Not executed yet')}

Study Objectives & Hypotheses:
${String(objectives || 'Not specified')}

Theoretical Framework:
${String(theory || 'Not specified')}`,
        config: {
          systemInstruction: `You are an expert biostatistician and IBM SPSS Syntax engineer. ${langNote}
MANDATORY RULES:
1. Start with a concise comment block (* ...) mapping each objective/hypothesis to the recommended statistical test (selecting parametric vs. non-parametric tests automatically when Shapiro-Wilk normality results are provided).
2. Begin executable syntax with: DATASET ACTIVATE DataSet1.
3. After FREQUENCIES or CROSSTABS blocks, include an OUTPUT MODIFY block that hides "Valid Percent" and "Cumulative Percent" and renames "Frequency"/"Count" to "N" and "Percent" to "%".
4. Output ONLY pure executable SPSS Syntax (.sps) with comments—do not wrap output in markdown code fences.`,
        },
      });

      const syntax = (response.text ?? '')
        .replace(/^```[a-z]*\n?/i, '')
        .replace(/```$/i, '')
        .trim();
      res.json({ syntax });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate SPSS syntax.';
      res.status(500).json({ error: message });
    }
  });

  // 3. Draft APA 7th Edition Chapter 4: Results
  app.post('/api/gemini/apa-report', async (req, res) => {
    try {
      const { title, statsSummary, objectives, extraStats, outputLang } = req.body ?? {};
      const ai = getGeminiClient();
      const isAR = outputLang === 'AR';

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Draft "${String(title || (isAR ? 'الفصل الرابع: النتائج' : 'Chapter 4: Results'))}".

Live Dataset Statistical Summary:
${String(statsSummary || 'No dataset loaded.')}

Study Objectives / Hypotheses:
${String(objectives || 'Not specified')}

Additional Inferential Test Notes:
${String(extraStats || 'None')}`,
        config: {
          systemInstruction: `You are an academic statistical writer strictly following APA 7th Edition publication standards. Write in ${
            isAR ? 'Formal Academic Arabic (اللغة العربية الأكاديمية الفصحى)' : 'Formal Academic English'
          }.
STRICT RULES:
1. Strictly objective numerical reporting ONLY: report exact N, n, %, M, SD, Min, Max, W, p, α, and inferential values without theoretical interpretation, explanation, or discussion (leave interpretation for Chapter 5).
2. Format titled tables clearly with "Table X" (or "جدول X") followed by a descriptive title line and pipe-delimited rows (Column 1 | Column 2 | Column 3) so the Word (.docx) exporter renders clean APA 7th borderless/horizontal-rule tables.
3. Never invent or hallucinate numbers; rely exclusively on the provided statistics.`,
        },
      });

      res.json({ report: (response.text ?? '').trim() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to draft APA 7th report.';
      res.status(500).json({ error: message });
    }
  });

  // 4. Proxy Google Form creation to user's Google Apps Script Web App URL
  app.post('/api/webhook/google-form', async (req, res) => {
    try {
      const { webhookUrl, payload } = req.body ?? {};
      if (!webhookUrl || typeof webhookUrl !== 'string' || !isAllowedGoogleScriptUrl(webhookUrl)) {
        res.status(400).json({
          error:
            'Please provide a valid HTTPS Google Apps Script Web App URL (https://script.google.com/...).',
        });
        return;
      }

      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload ?? {}),
        redirect: 'follow',
      });

      const rawText = await upstream.text();
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: `Unexpected response from Google Apps Script (HTTP ${upstream.status}). Ensure deployment access is set to "Anyone".`,
        });
        return;
      }

      if (!upstream.ok || data.status === 'error') {
        res.status(502).json({
          error: String(data.message || `Webhook error (${upstream.status})`),
        });
        return;
      }

      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reach Google Apps Script webhook.';
      res.status(502).json({ error: message });
    }
  });

  // 5. Optional Remote Update Check Proxy
  app.post('/api/check-update', async (req, res) => {
    try {
      const { updateUrl } = req.body ?? {};
      if (!updateUrl || typeof updateUrl !== 'string' || !isSafePublicHttpsUrl(updateUrl)) {
        res.status(400).json({ error: 'Provide a valid public HTTPS update manifest URL.' });
        return;
      }
      const resp = await fetch(updateUrl);
      if (!resp.ok) {
        res.status(502).json({ error: `Remote server returned HTTP ${resp.status}` });
        return;
      }
      const data = await resp.json();
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to check remote update URL.';
      res.status(502).json({ error: message });
    }
  });

  // 6. GitHub Releases Latest Version Proxy (safe fallback & web preview check)
  app.post('/api/github-latest-release', async (req, res) => {
    try {
      const rawRepo = typeof req.body?.repo === 'string' ? req.body.repo.trim() : '';
      const clean = rawRepo
        .replace(/^https?:\/\/github\.com\//i, '')
        .replace(/\/+$/, '');
      if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(clean)) {
        res.status(400).json({
          error: 'Enter a valid GitHub repository in owner/repo format.',
        });
        return;
      }

      const resp = await fetch(`https://api.github.com/repos/${clean}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'ai-research-spss-studio',
        },
      });

      if (resp.status === 404) {
        res.status(404).json({
          error: 'No published release found for this GitHub repository yet.',
        });
        return;
      }
      if (!resp.ok) {
        res.status(502).json({ error: `GitHub API returned HTTP ${resp.status}` });
        return;
      }

      const data = await resp.json();
      const assets: { name?: string; browser_download_url?: string }[] = Array.isArray(data?.assets)
        ? data.assets
        : [];
      const exeAsset =
        assets.find((a) => typeof a.name === 'string' && /setup.*\.exe$/i.test(a.name)) ||
        assets.find((a) => typeof a.name === 'string' && /\.exe$/i.test(a.name));

      res.json({
        repo: clean,
        tagName: String(data?.tag_name || ''),
        version: String(data?.tag_name || '').replace(/^v/i, ''),
        name: String(data?.name || ''),
        body: String(data?.body || ''),
        publishedAt: String(data?.published_at || ''),
        releaseUrl: String(data?.html_url || `https://github.com/${clean}/releases/latest`),
        downloadUrl: exeAsset?.browser_download_url || '',
        assetName: exeAsset?.name || '',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to contact GitHub Releases.';
      res.status(502).json({ error: message });
    }
  });

  // Vite dev middleware or static production assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const localDist = path.resolve(__dirname, 'dist');
    const parentDist = path.resolve(__dirname, '..', 'dist');
    const distPath = fs.existsSync(localDist) ? localDist : parentDist;
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');
  httpServer.listen(PORT, host, () => {
    console.log(`Alfaed State lab listening on http://${host}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
