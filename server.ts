import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config({ path: '.env.local' });
dotenv.config();

type AssistantMode = 'general' | 'fast' | 'search' | 'maps';

interface HistoryMessage {
  role: 'user' | 'model';
  text: string;
}

interface WebSource {
  title: string;
  uri: string;
}

interface MapReviewSnippet {
  text: string;
  uri?: string;
}

interface MapSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: MapReviewSnippet[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_GENERAL = 'gemini-4-hydrogen';
const MODEL_FAST = 'gemini-3.1-flash-lite';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function sanitizeSafeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function isValidMode(value: unknown): value is AssistantMode {
  return value === 'general' || value === 'fast' || value === 'search' || value === 'maps';
}

function parseLatLng(raw: unknown): { latitude: number; longitude: number } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const latitude = typeof obj.latitude === 'number' ? obj.latitude : Number.NaN;
  const longitude = typeof obj.longitude === 'number' ? obj.longitude : Number.NaN;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return undefined;
  }
  return { latitude, longitude };
}

function sanitizeHistory(raw: unknown): HistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: HistoryMessage[] = [];
  for (const item of raw.slice(-16)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const role = obj.role === 'user' || obj.role === 'model' ? obj.role : null;
    const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 3000) : '';
    if (role && text) {
      cleaned.push({ role, text });
    }
  }
  return cleaned;
}

function extractGroundingSources(response: unknown): {
  webSources: WebSource[];
  mapSources: MapSource[];
} {
  const webSources: WebSource[] = [];
  const mapSources: MapSource[] = [];
  const seenWeb = new Set<string>();
  const seenMaps = new Set<string>();

  const respObj = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
          maps?: {
            uri?: string;
            title?: string;
            placeId?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                googleMapsUri?: string;
                uri?: string;
                title?: string;
                reviewText?: string;
                text?: string;
              }>;
            };
          };
        }>;
      };
    }>;
  };

  const chunks = respObj?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) {
    return { webSources, mapSources };
  }

  for (const chunk of chunks) {
    if (chunk.web?.uri) {
      const safeUri = sanitizeSafeUrl(chunk.web.uri);
      if (safeUri && !seenWeb.has(safeUri)) {
        seenWeb.add(safeUri);
        webSources.push({
          title:
            typeof chunk.web.title === 'string' && chunk.web.title.trim()
              ? chunk.web.title.trim()
              : safeUri,
          uri: safeUri,
        });
      }
    }

    if (chunk.maps) {
      const safeMapUri = sanitizeSafeUrl(chunk.maps.uri);
      const rawSnippets = chunk.maps.placeAnswerSources?.reviewSnippets ?? [];
      const reviewSnippets: MapReviewSnippet[] = [];

      if (Array.isArray(rawSnippets)) {
        for (const snippet of rawSnippets.slice(0, 3)) {
          if (!snippet || typeof snippet !== 'object') continue;
          const textVal =
            (typeof snippet.reviewText === 'string' && snippet.reviewText.trim()) ||
            (typeof snippet.text === 'string' && snippet.text.trim()) ||
            (typeof snippet.title === 'string' && snippet.title.trim()) ||
            '';
          const snippetUri =
            sanitizeSafeUrl(snippet.googleMapsUri) ?? sanitizeSafeUrl(snippet.uri);
          if (textVal || snippetUri) {
            reviewSnippets.push({
              text: textVal || 'مراجعة من خرائط جوجل',
              uri: snippetUri,
            });
          }
        }
      }

      const key = safeMapUri || chunk.maps.placeId || chunk.maps.title || '';
      if (safeMapUri && key && !seenMaps.has(key)) {
        seenMaps.add(key);
        mapSources.push({
          title:
            typeof chunk.maps.title === 'string' && chunk.maps.title.trim()
              ? chunk.maps.title.trim()
              : 'موقع على خرائط جوجل',
          uri: safeMapUri,
          placeId: typeof chunk.maps.placeId === 'string' ? chunk.maps.placeId : undefined,
          reviewSnippets,
        });
      }
    }
  }

  return { webSources, mapSources };
}

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MEDIA_CACHE_CONTROL = 'public, max-age=604800, stale-while-revalidate=86400';
const DEV_IMAGE_CACHE_CONTROL = 'public, max-age=3600';
const HTML_CACHE_CONTROL = 'no-cache, must-revalidate';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/gemini/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'خدمة المساعد الذكي غير مهيأة حاليًا على الخادم (GEMINI_API_KEY غير مضبوط).',
        code: 'gemini/not-configured',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!rawMessage || rawMessage.length > 1500) {
      res.status(400).json({
        error: 'اكتب سؤالك في حدود 1 إلى 1500 حرف.',
        code: 'gemini/invalid-message',
      });
      return;
    }

    const mode: AssistantMode = isValidMode(body.mode) ? body.mode : 'general';
    const history = sanitizeHistory(body.history);
    const latLng = parseLatLng(body.latLng);
    const storeContext =
      typeof body.storeContext === 'string' ? body.storeContext.trim().slice(0, 4000) : '';

    const systemInstructionParts = [
      'أنت المساعد الرسمي لمتجر «AKHIR KALAM»، متجر مصري متخصص في المشغولات اليدوية والمنتجات التراثية والقطنية والخزفية والجلود والمكرمية.',
      'أجب باللغة العربية بأسلوب مهذب وواضح ومختصر ومفيد للعميل.',
      'سياسة الدفع المتاحة في المتجر هي الدفع كاش عند الاستلام (COD)، ويتم التوصيل لجميع المحافظات المفعلة.',
      'عند ترشيح منتجات من المتجر، التزم فقط بالمنتجات والأسعار والفئات المذكورة في بيانات المتجر أدناه ولا تخترع منتجات أو أسعار غير موجودة.',
      'إذا طُلب منك البحث عن صيحات الحرف أو العناية بالخامات أو الأسعار العامة، اعتمد على أداة البحث عند تفعيلها واذكر خلاصة دقيقة.',
      'إذا طُلب منك اقتراح أماكن أو معارض أو مناطق توصيل قريبة في مصر، اعتمد على أداة خرائط جوجل عند تفعيلها.',
    ];

    if (storeContext) {
      systemInstructionParts.push(`بيانات الكتالوج الحالية في المتجر:\n${storeContext}`);
    }

    const model = mode === 'fast' ? MODEL_FAST : MODEL_GENERAL;
    const contents = [
      ...history.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user' as const,
        parts: [{ text: rawMessage }],
      },
    ];

    const config: Record<string, unknown> = {
      systemInstruction: systemInstructionParts.join('\n\n'),
    };

    if (mode === 'search') {
      config.tools = [{ googleSearch: {} }];
    } else if (mode === 'maps') {
      config.tools = [{ googleMaps: {} }];
      if (latLng) {
        config.toolConfig = {
          retrievalConfig: {
            latLng,
          },
        };
      }
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });

      const text =
        response.text?.trim() ||
        'عذرًا، لم أتمكن من صياغة رد واضح حاليًا. جرّب إعادة صياغة سؤالك.';
      const { webSources, mapSources } = extractGroundingSources(response);

      res.json({
        text,
        model,
        mode,
        webSources,
        mapSources,
      });
    } catch (err) {
      console.error('Gemini API request failed:', err);
      const errObj = err as { status?: number; message?: string };
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
          ? errObj.status
          : 500;
      const isQuota = status === 429;
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'تم الوصول للحد المؤقت لاستخدام المساعد الذكي. حاول بعد قليل.'
          : 'تعذر الحصول على رد من المساعد الذكي حاليًا. حاول مرة أخرى.',
        code: isQuota ? 'gemini/rate-limited' : 'gemini/request-failed',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use('/src/assets/images', (_req, res, next) => {
      res.setHeader('Cache-Control', DEV_IMAGE_CACHE_CONTROL);
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const hashedAssetsDir = path.join(distDir, 'assets');

    if (fs.existsSync(hashedAssetsDir)) {
      app.use(
        '/assets',
        express.static(hashedAssetsDir, {
          etag: true,
          lastModified: true,
          immutable: true,
          maxAge: '365d',
          setHeaders: (res) => {
            res.setHeader('Cache-Control', IMMUTABLE_CACHE_CONTROL);
          },
        })
      );
    }

    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
          } else if (/\.(jpg|jpeg|png|webp|avif|svg|gif|ico|woff|woff2)$/i.test(filePath)) {
            res.setHeader('Cache-Control', MEDIA_CACHE_CONTROL);
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AKHIR KALAM server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
