import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface ReportAssistantRequest {
  question?: unknown;
  history?: unknown;
  campusContext?: unknown;
  language?: unknown;
}

interface TranscribeRequest {
  audioBase64?: unknown;
  mimeType?: unknown;
  language?: unknown;
}

interface HealthTriageRequest {
  species?: unknown;
  plantedOn?: unknown;
  observedSymptoms?: unknown;
  soilMoisture?: unknown;
  userRawNotes?: unknown;
  photoDataUrl?: unknown;
  language?: unknown;
}

const SUPPORTED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withGeminiRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    const isTransient =
      msg.includes('503') ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('high demand') ||
      msg.includes('ECONNRESET');
    if (!isTransient) throw err;
    await sleep(700);
    return await operation();
  }
}

function mapGeminiError(
  err: unknown,
  language: 'en' | 'hi',
  kind: 'assistant' | 'transcribe' | 'triage'
): { status: number; error: string } {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      error:
        language === 'hi'
          ? 'सर्वर की Gemini API कुंजी अमान्य है या अनुमति नहीं है।'
          : 'The server Gemini API key is invalid or lacks permission.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      error:
        language === 'hi'
          ? 'अभी AI अनुरोध सीमा पूरी हो गई है। कृपया कुछ सेकंड बाद फिर प्रयास करें।'
          : 'AI rate limit reached momentarily. Please try again in a few seconds.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      error:
        language === 'hi'
          ? 'Gemini सेवा पर अभी अधिक लोड है। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
          : 'Gemini service is temporarily busy. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    error:
      kind === 'transcribe'
        ? language === 'hi'
          ? 'आवाज़ को टेक्स्ट में बदला नहीं जा सका। कृपया फिर बोलें या टाइप करें।'
          : 'Unable to transcribe audio right now. Please try speaking again or type your question.'
        : kind === 'triage'
        ? language === 'hi'
          ? 'Gemini पौधा स्वास्थ्य जांच अभी उपलब्ध नहीं है।'
          : 'Unable to reach Gemini Plant Health Vision right now.'
        : language === 'hi'
        ? 'Canopy AI से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।'
        : 'Unable to reach Live Gemini Report Assistant right now. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const aiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      status: 'ok',
      aiConfigured,
      model: 'gemini-4-hydrogen',
      transcribeModel: 'gemini-3.5-transcribe',
    });
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    const body = (req.body || {}) as TranscribeRequest;
    const language = body.language === 'hi' ? 'hi' : 'en';

    if (typeof body.audioBase64 !== 'string' || body.audioBase64.trim().length === 0) {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }

    const stripped = body.audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (stripped.length < 16 || stripped.length > 7_000_000) {
      res.status(400).json({ error: 'Audio clip is empty or exceeds the maximum upload size.' });
      return;
    }

    const rawMime =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.split(';')[0].trim().toLowerCase()
        : 'audio/webm';
    const mimeType = SUPPORTED_AUDIO_MIME_TYPES.has(rawMime) ? rawMime : null;
    if (!mimeType) {
      res.status(400).json({ error: `Unsupported audio format: ${rawMime}` });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'hi'
            ? 'सर्वर पर Gemini API कुंजी सेट नहीं है। वॉइस ट्रांसक्रिप्शन के लिए GEMINI_API_KEY जोड़ें।'
            : 'Gemini API key is not configured on the server for voice transcription.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const transcribePrompt =
      language === 'hi'
        ? 'Transcribe this spoken campus tree tracker query in Hindi (Devanagari script). Keep any spoken tree tags like GLA-NEEM-001 or campus block codes like AB-I in uppercase Latin letters/numbers. Return ONLY the clean transcribed sentence with no quotes or extra commentary.'
        : 'Transcribe this spoken campus tree tracker query in clear English. Keep any tree tags like GLA-NEEM-001 or GLA University campus block names accurate. Return ONLY the clean transcribed sentence with no quotes or extra commentary.';

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: stripped,
                },
              },
              { text: transcribePrompt },
            ],
          },
        })
      );

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          error:
            language === 'hi'
              ? 'आवाज़ स्पष्ट नहीं थी, कृपया फिर से बोलें या लिखकर पूछें।'
              : 'No clear speech was detected. Please try speaking again or type your question.',
        });
        return;
      }

      res.json({
        transcript,
        model: 'gemini-3.5-transcribe',
        language,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err, language, 'transcribe');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  app.post('/api/ai/report-assistant', async (req, res) => {
    const body = (req.body || {}) as ReportAssistantRequest;
    const language = body.language === 'hi' ? 'hi' : 'en';

    if (typeof body.question !== 'string' || body.question.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a question for the report assistant.' });
      return;
    }

    const question = body.question.trim().slice(0, 1000);

    if (!body.campusContext || typeof body.campusContext !== 'object') {
      res.status(400).json({ error: 'Campus report context is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'hi'
            ? 'सर्वर पर Gemini API कुंजी कॉन्फ़िगर नहीं है। लाइव AI असिस्टेंट उपयोग करने के लिए Settings > Secrets में GEMINI_API_KEY जोड़ें।'
            : 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets to use the Live AI Report Assistant.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const safeHistory: HistoryTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is HistoryTurn =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as HistoryTurn).role === 'user' ||
                (item as HistoryTurn).role === 'assistant') &&
              typeof (item as HistoryTurn).text === 'string'
          )
          .slice(-6)
          .map((item) => ({
            role: item.role,
            text: item.text.slice(0, 600),
          }))
      : [];

    const contextString = JSON.stringify(body.campusContext).slice(0, 48000);

    const languageDirective =
      language === 'hi'
        ? `6. LANGUAGE REQUIREMENT (HINDI): Write "answer", "highlights[].label", and "suggestedActions[].buttonLabel" in clear, natural Hindi (Devanagari script) easy for students and gardeners to read. Keep physical tree tags (e.g., GLA-NEEM-001), numbers, and canonical filter enums (view, statusFilter, zoneId, taskStatusFilter, activityFilter) in their exact canonical schema/context values so app filters work accurately.`
        : `6. LANGUAGE REQUIREMENT (ENGLISH): Write "answer", "highlights[].label", and "suggestedActions[].buttonLabel" in clear, natural English.`;

    const systemInstruction = `You are the Canopy Campus Sustainability & Tree Report Assistant for GLA University, Mathura.
Your job is to help Eco-Club (Prakriti Club) volunteers, Campus Gardeners, and faculty auditors find tree reports, survival rates, growth trends, care task bottlenecks, and NAAC/ESG audit figures quickly and accurately.

STRICT GROUNDING RULES:
1. Answer ONLY using facts from the provided JSON campusContext. Never invent tree tags, species, zones, or metrics that are not present.
2. Cite exact tree tags (e.g., GLA-NEEM-001), zone names, and numeric figures when relevant.
3. Keep the answer concise, practical, and easy to scan (2-5 sentences or crisp bullet lines).
4. Always provide up to 3 relevant "suggestedActions" that let the user jump straight to the matching view with filters applied:
   - Use view = "trees" with optional statusFilter ("Healthy" | "Needs Attention" | "Critical" | "Deceased / Removed"), zoneId (exact zone id from context), speciesFilter, activityFilter ("active" | "all" | "inactive"), onlyNeedsCheckup (true/false), or searchQuery.
   - Use view = "schedule" with optional taskStatusFilter ("all" | "open" | "scheduled" | "overdue" | "completed" | "cancelled") or zoneId.
   - Use view = "tree-details" with exact treeId when the user asks about a single specific tree.
   - Use view = "reports" when the user asks for NAAC/ESG audit exports or campus-wide analytics.
5. Never recommend restricted chemical pesticides or claim lab-confirmed botanical diagnoses.
${languageDirective}`;

    const conversationSummary =
      safeHistory.length > 0
        ? `Recent conversation:\n${safeHistory
            .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
            .join('\n')}\n\n`
        : '';

    const prompt = `${conversationSummary}Preferred Response Language: ${
      language === 'hi' ? 'Hindi (Devanagari)' : 'English'
    }\nCurrent Campus Data Snapshot (JSON):\n${contextString}\n\nUser Question: ${question}`;

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: {
                  type: Type.STRING,
                  description:
                    'Concise, accurate answer grounded strictly in the provided campus data.',
                },
                highlights: {
                  type: Type.ARRAY,
                  description: 'Up to 3 key metric callouts relevant to the question.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                    },
                  },
                },
                suggestedActions: {
                  type: Type.ARRAY,
                  description:
                    'Up to 3 clickable app navigation / instant filter actions matching the answer.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      buttonLabel: { type: Type.STRING },
                      view: {
                        type: Type.STRING,
                        description:
                          'One of: trees, schedule, reports, tree-details',
                      },
                      treeId: { type: Type.STRING },
                      statusFilter: { type: Type.STRING },
                      zoneId: { type: Type.STRING },
                      speciesFilter: { type: Type.STRING },
                      activityFilter: { type: Type.STRING },
                      onlyNeedsCheckup: { type: Type.BOOLEAN },
                      searchQuery: { type: Type.STRING },
                      taskStatusFilter: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        answer?: string;
        highlights?: Array<{ label: string; value: string }>;
        suggestedActions?: Array<Record<string, unknown>>;
      };

      res.json({
        answer:
          typeof parsed.answer === 'string' && parsed.answer.trim()
            ? parsed.answer.trim()
            : language === 'hi'
            ? 'कैंपस डेटा की जांच की गई, लेकिन उत्तर तैयार नहीं हो सका। कृपया प्रश्न दोबारा पूछें।'
            : 'I reviewed the campus data but could not format a summary. Please try rephrasing your question.',
        highlights: Array.isArray(parsed.highlights)
          ? parsed.highlights.slice(0, 3)
          : [],
        suggestedActions: Array.isArray(parsed.suggestedActions)
          ? parsed.suggestedActions.slice(0, 3)
          : [],
        model: 'gemini-4-hydrogen',
        language,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err, language, 'assistant');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  app.post('/api/ai/health-triage', async (req, res) => {
    const body = (req.body || {}) as HealthTriageRequest;
    const language = body.language === 'hi' ? 'hi' : 'en';
    const species =
      typeof body.species === 'string' && body.species.trim()
        ? body.species.trim().slice(0, 80)
        : 'Campus Tree';
    const plantedOn =
      typeof body.plantedOn === 'string' ? body.plantedOn.trim().slice(0, 20) : '';
    const soilMoisture =
      typeof body.soilMoisture === 'string' ? body.soilMoisture.trim().slice(0, 40) : 'Unknown';
    const userRawNotes =
      typeof body.userRawNotes === 'string' ? body.userRawNotes.trim().slice(0, 600) : '';
    const observedSymptoms = Array.isArray(body.observedSymptoms)
      ? body.observedSymptoms
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 12)
      : [];

    let inlineImage: { mimeType: string; data: string } | null = null;
    if (typeof body.photoDataUrl === 'string' && body.photoDataUrl.trim().length > 0) {
      const match = body.photoDataUrl
        .trim()
        .match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        res.status(400).json({
          error: 'Photo must be a valid base64 JPEG, PNG, or WebP data URL.',
        });
        return;
      }
      const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
      const base64Data = match[2];
      if (base64Data.length > 6_000_000) {
        res.status(400).json({ error: 'Uploaded image exceeds maximum size.' });
        return;
      }
      inlineImage = { mimeType, data: base64Data };
    }

    if (observedSymptoms.length === 0 && userRawNotes.length < 5 && !inlineImage) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'कृपया कम से कम एक लक्षण चुनें, नोट लिखें, या पेड़ की फोटो अपलोड करें।'
            : 'Please select at least one symptom, enter 5+ characters of notes, or attach a field photo.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          language === 'hi'
            ? 'सर्वर पर Gemini API कुंजी कॉन्फ़िगर नहीं है।'
            : 'Gemini API key is not configured on the server.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    const systemInstruction = `You are a practical horticulture field triage assistant for GLA University (Mathura, semi-arid North India climate).
You inspect volunteer field observations and optional tree/sapling photographs to draft a structured, cautious Care Visit suggestion.

STRICT SAFETY & ACCURACY RULES:
1. Never claim lab-confirmed pathology. Frame observations as field guidance and escalate uncertain or severe issues to Campus Gardeners.
2. Never recommend restricted or harsh chemical pesticides; prefer cultural practices (deep slow-soak irrigation, organic leaf mulching, drainage aeration, bamboo staking, or mild organic neem-oil evaluation by gardeners).
3. If an attached photo is blurry, unrelated to a plant/tree/soil, or strongly contradicts the selected symptoms, set confidence_level to "low" or "insufficient_data", set suggested_status to "ABSTAIN", and explain why in abstained_reason.
4. Keep drafted_visit_note concise, actionable, and editable (2-4 sentences, max 500 chars).
5. Use ${
      language === 'hi'
        ? 'clear, natural Hindi (Devanagari script) for visual_findings, drafted_visit_note, recommended_follow_up.summary, caution_disclaimer, and abstained_reason.'
        : 'clear, practical English for all text fields.'
    }
6. Canonical enums MUST stay exact English strings:
   - confidence_level: "high" | "medium" | "low" | "insufficient_data"
   - suggested_status: "Healthy" | "Needs Attention" | "Critical" | "ABSTAIN"
   - recommended_follow_up.action: "Watering" | "Weeding" | "Fertilizing" | "Mulching" | "Pruning" | "Pest Treatment" | "Health Inspection"`;

    const promptText = `Analyze this campus tree checkup:
- Species: ${species}
- Planted On: ${plantedOn || 'Unknown'}
- Soil Moisture: ${soilMoisture}
- Selected Symptoms: ${observedSymptoms.length > 0 ? observedSymptoms.join(', ') : 'None selected'}
- Volunteer Notes: ${userRawNotes || 'None'}
- Photo Attached: ${inlineImage ? 'Yes (see attached image)' : 'No photo provided'}`;

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];
    if (inlineImage) {
      parts.push({ inlineData: inlineImage });
    }
    parts.push({ text: promptText });

    const validActions = new Set([
      'Watering',
      'Weeding',
      'Fertilizing',
      'Mulching',
      'Pruning',
      'Pest Treatment',
      'Health Inspection',
    ]);
    const validStatuses = new Set(['Healthy', 'Needs Attention', 'Critical']);

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                confidence_level: { type: Type.STRING },
                suggested_status: { type: Type.STRING },
                visual_findings: { type: Type.STRING },
                drafted_visit_note: { type: Type.STRING },
                recommended_follow_up: {
                  type: Type.OBJECT,
                  properties: {
                    action: { type: Type.STRING },
                    suggested_days_from_now: { type: Type.NUMBER },
                    summary: { type: Type.STRING },
                  },
                },
                caution_disclaimer: { type: Type.STRING },
                abstained_reason: { type: Type.STRING },
              },
            },
          },
        })
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        confidence_level?: string;
        suggested_status?: string;
        visual_findings?: string;
        drafted_visit_note?: string;
        recommended_follow_up?: {
          action?: string;
          suggested_days_from_now?: number;
          summary?: string;
        };
        caution_disclaimer?: string;
        abstained_reason?: string;
      };

      const conf =
        parsed.confidence_level === 'high' ||
        parsed.confidence_level === 'medium' ||
        parsed.confidence_level === 'low' ||
        parsed.confidence_level === 'insufficient_data'
          ? parsed.confidence_level
          : 'medium';

      const suggestedStatus =
        parsed.suggested_status && validStatuses.has(parsed.suggested_status)
          ? (parsed.suggested_status as 'Healthy' | 'Needs Attention' | 'Critical')
          : null;

      const followUpAction =
        parsed.recommended_follow_up?.action &&
        validActions.has(parsed.recommended_follow_up.action)
          ? parsed.recommended_follow_up.action
          : 'Health Inspection';

      const followUpDays = Number.isFinite(
        Number(parsed.recommended_follow_up?.suggested_days_from_now)
      )
        ? Math.max(
            1,
            Math.min(
              30,
              Math.round(Number(parsed.recommended_follow_up?.suggested_days_from_now))
            )
          )
        : 2;

      res.json({
        execution_mode: 'Live API Connected',
        confidence_level: conf,
        suggested_status: suggestedStatus,
        visual_findings:
          typeof parsed.visual_findings === 'string'
            ? parsed.visual_findings.trim()
            : undefined,
        drafted_visit_note:
          typeof parsed.drafted_visit_note === 'string'
            ? parsed.drafted_visit_note.trim().slice(0, 900)
            : '',
        recommended_follow_up:
          conf === 'insufficient_data'
            ? null
            : {
                action: followUpAction,
                suggested_days_from_now: followUpDays,
                summary:
                  typeof parsed.recommended_follow_up?.summary === 'string' &&
                  parsed.recommended_follow_up.summary.trim()
                    ? parsed.recommended_follow_up.summary.trim()
                    : 'Follow-up care check.',
              },
        caution_disclaimer:
          typeof parsed.caution_disclaimer === 'string' &&
          parsed.caution_disclaimer.trim()
            ? parsed.caution_disclaimer.trim()
            : language === 'hi'
            ? 'केवल मार्गदर्शन — यह प्रयोगशाला निदान नहीं है; गंभीर मामलों में कैंपस माली को दिखाएं।'
            : 'Guidance only — generated by Live Gemini Vision & Triage (not a lab diagnosis). Escalate severe cases to a Campus Gardener.',
        abstained_reason:
          typeof parsed.abstained_reason === 'string' && parsed.abstained_reason.trim()
            ? parsed.abstained_reason.trim()
            : undefined,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err, language, 'triage');
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Canopy server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Canopy server:', err);
  process.exit(1);
});
