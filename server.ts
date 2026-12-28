import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { getLanguageByCode, getSpeechCodeForLang } from "./src/data/languages.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "12mb" }));

function getLangDisplayName(code: string): string {
  if (!code || code === "auto") return "Auto-Detect (Any World Language or Banglish)";
  const lang = getLanguageByCode(code);
  return lang.nativeName && lang.nativeName !== lang.name
    ? `${lang.name} (${lang.nativeName})`
    : lang.name;
}

const CACHE_FILE = "/tmp/aurora3d-api-cache-v2.json";
const MAX_CACHE_ENTRIES = 1000;
const apiCache = new Map<string, unknown>();
const inFlightRequests = new Map<string, Promise<unknown>>();
let cachePersistTimer: NodeJS.Timeout | null = null;

// Hydrate persistent cache from disk on boot so repeat lookups are 1-3ms even after restarts
try {
  if (fs.existsSync(CACHE_FILE)) {
    const raw = fs.readFileSync(CACHE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Array<[string, unknown]>;
    if (Array.isArray(parsed)) {
      for (const [k, v] of parsed.slice(-MAX_CACHE_ENTRIES)) {
        if (typeof k === "string" && v !== undefined) {
          apiCache.set(k, v);
        }
      }
    }
  }
} catch {
  // Ignore corrupted disk cache
}

function scheduleDiskCacheSave(): void {
  if (cachePersistTimer) return;
  cachePersistTimer = setTimeout(() => {
    cachePersistTimer = null;
    try {
      const entries = Array.from(apiCache.entries()).slice(-MAX_CACHE_ENTRIES);
      fs.writeFileSync(CACHE_FILE, JSON.stringify(entries), "utf-8");
    } catch {
      // Ignore disk write issues
    }
  }, 800);
}

function setCache(key: string, value: unknown): void {
  if (apiCache.has(key)) {
    apiCache.delete(key);
  } else if (apiCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = apiCache.keys().next().value;
    if (oldestKey) apiCache.delete(oldestKey);
  }
  apiCache.set(key, value);
  scheduleDiskCacheSave();
}

async function runCoalesced<T>(cacheKey: string, factory: () => Promise<T>): Promise<T> {
  const cached = apiCache.get(cacheKey);
  if (cached !== undefined) return cached as T;

  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const promise = factory()
    .then((result) => {
      setCache(cacheKey, result);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioKey = "";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Dedicated v1beta client for Gemini TTS (gemini-3.8-flash-lite-tts) & Transcription (gemini-3.5-transcribe)
function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (cachedAudioAi && cachedAudioKey === apiKey) return cachedAudioAi;
  cachedAudioKey = apiKey;
  cachedAudioAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return cachedAudioAi;
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  if (!cleaned) {
    throw new Error("Empty response received from Gemini API.");
  }
  return JSON.parse(cleaned) as T;
}

function extractRetrySeconds(msg: string): number {
  const m = msg.match(/retry in\s+([0-9.]+)s/i);
  if (m) {
    const sec = Number(m[1]);
    if (Number.isFinite(sec) && sec > 0) return Math.min(45, Math.ceil(sec));
  }
  return 18;
}

function isQuotaOrRateLimitError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

function isTransientOrModelError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /503|502|504|UNAVAILABLE|overloaded|high demand|429|RESOURCE_EXHAUSTED|quota|rate.?limit|ECONNRESET|ETIMEDOUT|NOT_FOUND|404/i.test(
    msg
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error && error.message ? error.message : fallback;
  if (isQuotaOrRateLimitError(error)) {
    const waitSec = extractRetrySeconds(raw);
    return `Too many requests right now — please wait ${waitSec}s and try again (auto-retrying).`;
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not JSON-formatted error message
  }
  return raw;
}

interface FastModelSlot {
  model: string;
  thinkingLevel: "minimal" | "low";
}

// Valid, current Gemini models (no deprecated gemini-2.5-* models)
const FAST_MODEL_POOL: FastModelSlot[] = [
  { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
  { model: "gemini-4-hydrogen", thinkingLevel: "low" },
];

const modelCooldownUntil = new Map<string, number>();

/**
 * Quota-resilient structured JSON call via the Gemini Interactions API (`ai.interactions.create`).
 * Rotates between `gemini-3.5-flash-lite` and `gemini-4-hydrogen`, skipping any model on 429 cooldown.
 */
async function generateFastJson<T>(
  ai: GoogleGenAI,
  contents: string,
  responseSchema: Record<string, unknown>
): Promise<T> {
  let lastError: unknown;

  for (let pass = 0; pass < 2; pass++) {
    const now = Date.now();
    const healthy = FAST_MODEL_POOL.filter((m) => (modelCooldownUntil.get(m.model) ?? 0) <= now);
    const cooling = FAST_MODEL_POOL.filter((m) => (modelCooldownUntil.get(m.model) ?? 0) > now).sort(
      (a, b) => (modelCooldownUntil.get(a.model) ?? 0) - (modelCooldownUntil.get(b.model) ?? 0)
    );
    const order = [...healthy, ...cooling];

    for (let i = 0; i < order.length; i++) {
      const slot = order[i];
      const cooldownEnd = modelCooldownUntil.get(slot.model) ?? 0;
      if (cooldownEnd > Date.now() && healthy.length === 0) {
        const waitMs = Math.min(4500, Math.max(500, cooldownEnd - Date.now()));
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      try {
        const interaction = await ai.interactions.create({
          model: slot.model,
          input: contents,
          generation_config: { thinking_level: slot.thinkingLevel },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: responseSchema,
          },
        });
        return parseJsonResponse<T>(interaction.output_text);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err ?? "");
        if (isQuotaOrRateLimitError(err)) {
          const sec = extractRetrySeconds(msg);
          modelCooldownUntil.set(slot.model, Date.now() + sec * 1000);
          continue;
        }
        if (/NOT_FOUND|404/i.test(msg)) {
          modelCooldownUntil.set(slot.model, Date.now() + 10 * 60 * 1000);
          continue;
        }
        if (isTransientOrModelError(err)) {
          modelCooldownUntil.set(slot.model, Date.now() + 5000);
          continue;
        }
        throw err;
      }
    }

    // Only do a second pass if the last error was a transient rate-limit / 503 error
    if (!isTransientOrModelError(lastError)) {
      break;
    }
  }
  throw lastError;
}

// ============================================================================
// STAGE 1: INSTANT QUICK TRANSLATION (~1s) + 2050 SPATIAL FEATURES
// ============================================================================
app.post("/api/translate/quick", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const sourceLang = typeof req.body?.sourceLang === "string" ? req.body.sourceLang.trim() : "auto";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim() : "bn";
    const contextScene = typeof req.body?.contextScene === "string" && req.body.contextScene.trim()
      ? req.body.contextScene.trim()
      : "Everyday";

    if (!text) return res.status(400).json({ error: "Text is required." });
    if (text.length > 5000) return res.status(400).json({ error: "Text exceeds maximum length of 5,000 characters." });

    const cacheKey = `quick-v3::${sourceLang}::${targetLang}::${contextScene.toLowerCase()}::${text.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const sourceLangName = getLangDisplayName(sourceLang);
    const targetLangName = getLangDisplayName(targetLang);

    const prompt = `Translate ${JSON.stringify(text)} (${sourceLangName} -> ${targetLangName}) with Context Scene: "${contextScene}".
AUTO-DETECT SOURCE LANGUAGE & BANGLISH:
- Detect the EXACT language of the input (even if sourceLang is "auto" or any language among 100+ world languages).
- Set detectedSourceLang: ISO code (e.g. "en", "bn", "ja", "ar", "es", "fr", "hi", "ur", or "banglish" if Romanized Bengali).
- Set detectedSourceLangName: clean human label (e.g. "English", "Bengali (বাংলা)", "Japanese (日本語)", "Arabic (العربية)", or "Banglish").
- CRITICAL BANGLISH AUTO-DETECTION:
  * Check if input is Banglish (Bengali written in Latin letters, e.g., "ami ekjon student", "tumi kemon acho", "ami bhat khabo").
  * If YES: set isBanglish: true, detectedSourceLang: "banglish", detectedSourceLangName: "Banglish", exactBengali: natural বাংলা script, exactEnglish: natural English, and translatedText: exactBengali if targetLang is "bn", exactEnglish if targetLang is "en", else translate to ${targetLangName}.
  * If NO: set isBanglish: false, exactBengali: natural Bengali meaning if relevant (else ""), exactEnglish: natural English version if source is non-English or the cleaned English text, and translatedText: best primary translation in ${targetLangName} tuned for the "${contextScene}" domain.

ALL fields ending in "Target" and suggestion "term" MUST be in natural ${targetLangName} script.
Return concise, accurate JSON with ALL these fields:
- detectedSourceLang, detectedSourceLangName
- translatedText, isBanglish, exactBengali, exactEnglish
- phonetic: US IPA (or romanized pronunciation for non-Latin scripts), phoneticUk: UK IPA
- syllableBreakdown: interactive syllable & stress breakdown with UPPERCASE stressed syllable separated by " · " for words or short phrases (e.g. "re · SIL · i · ent", "in · TER · na · tion · al", or key stressed phrase syllables for longer sentences)
- emotionHex: a vivid hex color string matching the emotional mood of the text (e.g. "#38BDF8" calm/neutral, "#10B981" positive/warm, "#F59E0B" energetic/urgent, "#F43F5E" passionate/warning, "#8B5CF6" academic/formal, "#EC4899" romantic/expressive)
- toneVariants: object with 3 instant alternative renderings of translatedText in ${targetLangName}:
  * casual: warm, friendly everyday speech
  * corporate: polished executive/business tone
  * ieltsBand8: sophisticated, high-register Band 8.5 academic/eloquent expression
- culturalRisk: { level: "safe" | "caution" | "risky", warningBn: short 1-sentence Bengali note explaining if a literal translation could sound blunt, awkward, overly formal, or culturally sensitive (if safe, give a reassuring 1-line Bangla cultural tip) }
- backTranslationXray: literal word-for-word reverse translation of translatedText back into the source language (or English) so the user can X-ray the exact nuance
- nativeReactionBn: short 1-sentence Bengali explanation of how a native speaker actually feels/reacts when hearing this translation
- quickExamples: 2 easy, everyday real-life example sentences (context, en, target in ${targetLangName})
- detectedInfo: inputType ("word"|"phrase"|"sentence"), primaryPos, primaryPosTarget, allPos (array), verbFormDetected, verbType, grammarSummary (1 short clear sentence), grammarSummaryTarget (1 short clear sentence in ${targetLangName})
- suggestionsByPos: 1-3 Part of Speech groups with 2-4 alternative translations in ${targetLangName}, backTranslations, frequency ("common"|"moderate"|"rare"), register.`;

    const data = await runCoalesced(cacheKey, async () => {
      const generated = await generateFastJson<Record<string, unknown>>(ai, prompt, {
        type: "object",
        required: [
          "detectedSourceLang",
          "detectedSourceLangName",
          "translatedText",
          "isBanglish",
          "exactBengali",
          "exactEnglish",
          "phonetic",
          "phoneticUk",
          "syllableBreakdown",
          "emotionHex",
          "toneVariants",
          "culturalRisk",
          "backTranslationXray",
          "nativeReactionBn",
          "quickExamples",
          "detectedInfo",
          "suggestionsByPos",
        ],
        properties: {
          detectedSourceLang: { type: "string" },
          detectedSourceLangName: { type: "string" },
          translatedText: { type: "string" },
          isBanglish: { type: "boolean" },
          exactBengali: { type: "string" },
          exactEnglish: { type: "string" },
          phonetic: { type: "string" },
          phoneticUk: { type: "string" },
          syllableBreakdown: { type: "string" },
          emotionHex: { type: "string" },
          toneVariants: {
            type: "object",
            required: ["casual", "corporate", "ieltsBand8"],
            properties: {
              casual: { type: "string" },
              corporate: { type: "string" },
              ieltsBand8: { type: "string" },
            },
          },
          culturalRisk: {
            type: "object",
            required: ["level", "warningBn"],
            properties: {
              level: { type: "string" },
              warningBn: { type: "string" },
            },
          },
          backTranslationXray: { type: "string" },
          nativeReactionBn: { type: "string" },
          quickExamples: {
            type: "array",
            items: {
              type: "object",
              required: ["context", "en", "target"],
              properties: {
                context: { type: "string" },
                en: { type: "string" },
                target: { type: "string" },
              },
            },
          },
          detectedInfo: {
            type: "object",
            required: [
              "inputType",
              "primaryPos",
              "primaryPosTarget",
              "allPos",
              "verbFormDetected",
              "verbType",
              "grammarSummary",
              "grammarSummaryTarget",
            ],
            properties: {
              inputType: { type: "string" },
              primaryPos: { type: "string" },
              primaryPosTarget: { type: "string" },
              allPos: { type: "array", items: { type: "string" } },
              verbFormDetected: { type: "string" },
              verbType: { type: "string" },
              grammarSummary: { type: "string" },
              grammarSummaryTarget: { type: "string" },
            },
          },
          suggestionsByPos: {
            type: "array",
            items: {
              type: "object",
              required: ["partOfSpeech", "partOfSpeechTarget", "items"],
              properties: {
                partOfSpeech: { type: "string" },
                partOfSpeechTarget: { type: "string" },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["term", "backTranslations", "frequency", "register"],
                    properties: {
                      term: { type: "string" },
                      backTranslations: { type: "array", items: { type: "string" } },
                      frequency: { type: "string" },
                      register: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      });
      generated.inputText = text;
      generated.sourceLang = sourceLang;
      generated.targetLang = targetLang;
      generated.contextScene = contextScene;
      return generated;
    });

    return res.json(data);
  } catch (error: unknown) {
    console.error("Quick translation error:", error);
    return res
      .status(isQuotaOrRateLimitError(error) ? 429 : 500)
      .json({ error: getErrorMessage(error, "Translation failed.") });
  }
});

// ============================================================================
// REAL-TIME GRAMMARLY-STYLE SPELLCHECK, POS/GRAMMAR FIXER & BANGLISH DETECTOR
// ============================================================================
app.post("/api/writing-assist", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) return res.status(400).json({ error: "Text is required." });
    if (text.length > 2000) return res.status(400).json({ error: "Text exceeds maximum length of 2,000 characters." });

    const cacheKey = `assist-v1::${text.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const prompt = `You are a precision real-time Writing Assistant (like Grammarly) plus a Banglish detector for ${JSON.stringify(text)}.

STEP 1 — BANGLISH DETECTION:
Check if the text is Banglish (Bengali written using English/Latin letters, e.g., "ami rony", "ami ekjon student", "tumi kemon acho", "ami bhat khabo", "ajke brishti hocche", "amar bari dhaka").
- If YES (isBanglish: true):
  * banglishToBengali: exact, natural Bengali script (বাংলা)
  * banglishToEnglish: exact, natural, grammatically perfect English sentence
  * issues: [] (do NOT flag Banglish words as English spelling errors)
  * isPerfect: true
  * correctedSentence: banglishToEnglish

STEP 2 — ENGLISH SPELLING, GRAMMAR & PARTS-OF-SPEECH STRUCTURE CHECK (when isBanglish is false):
Inspect EVERY word and sentence structure carefully for:
1. Spelling mistakes (e.g. "studeent" -> "student", "indivusual" -> "individual", "beautifull" -> "beautiful", "helo" -> "hello", "wrk" -> "work") -> category: "spelling"
2. Grammar / Subject-Verb agreement / Tense / Article / Preposition errors (e.g. "I is a student" -> original: "is", suggestions: ["am"]; "She go to school" -> original: "go", suggestions: ["goes", "went"]; "an university" -> original: "an", suggestions: ["a"]) -> category: "grammar"
3. Wrong Part of Speech (Noun / Verb / Adjective / Adverb confusion, e.g. "She sings beautiful" -> original: "beautiful", suggestions: ["beautifully"]; "He is a beauty boy" -> original: "beauty", suggestions: ["handsome", "good-looking"]; "She runs fastly" -> original: "fastly", suggestions: ["fast"]) -> category: "pos"
4. Sentence structure / word-order issues -> category: "structure"

CRITICAL RULES FOR issues[]:
- Each issue.original MUST be an EXACT case-matching substring copied verbatim from ${JSON.stringify(text)} so the UI can underline it in red!
- Keep issue.original concise (1 to 3 words — the exact wrong word or short phrase).
- Provide 1 to 3 crisp replacement options in suggestions[].
- Provide partOfSpeechHint (e.g. "Spelling", "Verb agreement", "Adverb form", "Article / Noun", "Preposition").
- Provide crisp 1-line explanationEn and natural Bengali explanationBn.
- If the input is a valid, correctly spelled English word or grammatically correct sentence (or pure Bengali script), return issues: [], isPerfect: true, correctedSentence: ${JSON.stringify(text)}.`;

    const data = await runCoalesced(cacheKey, async () => {
      const result = await generateFastJson<Record<string, unknown>>(ai, prompt, {
        type: "object",
        required: [
          "isBanglish",
          "banglishToBengali",
          "banglishToEnglish",
          "isPerfect",
          "correctedSentence",
          "issues",
        ],
        properties: {
          isBanglish: { type: "boolean" },
          banglishToBengali: { type: "string" },
          banglishToEnglish: { type: "string" },
          isPerfect: { type: "boolean" },
          correctedSentence: { type: "string" },
          issues: {
            type: "array",
            items: {
              type: "object",
              required: [
                "original",
                "suggestions",
                "category",
                "partOfSpeechHint",
                "explanationEn",
                "explanationBn",
              ],
              properties: {
                original: { type: "string" },
                suggestions: { type: "array", items: { type: "string" } },
                category: { type: "string" },
                partOfSpeechHint: { type: "string" },
                explanationEn: { type: "string" },
                explanationBn: { type: "string" },
              },
            },
          },
        },
      });
      result.inputText = text;
      return result;
    });

    return res.json(data);
  } catch (error: unknown) {
    console.error("Writing assist error:", error);
    return res
      .status(isQuotaOrRateLimitError(error) ? 429 : 500)
      .json({ error: getErrorMessage(error, "Writing check failed.") });
  }
});

// ============================================================================
// STAGE 2: DEEP WORD INTELLIGENCE (VERB V1-V5, ALL POS, VISUALS, FAMILY)
// ============================================================================
app.post("/api/translate/details", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const sourceLang = typeof req.body?.sourceLang === "string" ? req.body.sourceLang.trim() : "en";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim() : "bn";

    if (!text) return res.status(400).json({ error: "Text is required." });
    if (text.length > 5000) return res.status(400).json({ error: "Text exceeds maximum length of 5,000 characters." });

    const cacheKey = `details-v4::${sourceLang}::${targetLang}::${text.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const sourceLangName = getLangDisplayName(sourceLang);
    const targetLangName = getLangDisplayName(targetLang);

    const prompt = `Generate a complete bilingual deep linguistic profile for ${JSON.stringify(text)} (${sourceLangName} -> ${targetLangName}).
EVERY target field ("targetMeaning", "exampleTarget", "captionTarget", "partOfSpeechTarget", "titleTarget", "rootTargetMeaning", "contextTarget", "meaningTarget", "meaning", "target") MUST be in natural ${targetLangName} script (e.g. বাংলা for Bengali).

Required sections:
1. verbFormsSection (CRITICAL — ALWAYS RETURN ALL 5 FORMS V1-V5 + PHRASAL VERBS!):
   - ALWAYS set hasVerbForms: true and ALWAYS return ALL 5 forms in exact order:
     * V1 (Base Form — e.g. walk / go / have / do good / improve)
     * V2 (Past Simple — e.g. walked / went / had / did good / improved)
     * V3 (Past Participle — e.g. walked / gone / had / done good / improved)
     * V4 (Present Participle / -ing — e.g. walking / going / having / doing good / improving)
     * V5 (3rd Person Singular / -s — e.g. walks / goes / has / does good / improves)
   - Case A (Input is a verb in any form like "walk", "walked", "working", "went", "take", "give", "look"): set isDerivedFromWordFamily: false, baseVerb = its V1 base verb, conjugate all V1-V5 forms.
   - Case B (Input is a full sentence like "Do you want to have tea?" or "She goes to school"): extract the MAIN ACTION VERB of that sentence (e.g. "have", "go"), set baseVerb = that main verb's V1 base form, conjugate all V1-V5 forms!
   - Case C (Input is a noun/adj/adv with a root or derived verb like "attractiveness" -> "attract", "beauty" -> "beautify", "decision" -> "decide"): set isDerivedFromWordFamily: true, baseVerb = that root verb, note that it is derived from the root verb, and conjugate all V1-V5 forms.
   - Case D (Input is a pure adjective/noun/preposition with no single-word verb like "good", "nice", "happy", "in", "at", "on"): set isDerivedFromWordFamily: true, baseVerb = its primary natural verb phrase or closest verb (e.g. for "good" -> "do good"; for "nice" -> "be nice"; for "in" -> "go in"), explain clearly in note, and ALWAYS return ALL 5 V1-V5 forms with tense-accurate targetMeaning in ${targetLangName} and detailed exampleSource + exampleTarget!
   - PHRASAL VERBS & VERB PHRASES (CRITICAL — ALWAYS POPULATE phrasalVerbs with 5 to 8 real, everyday phrasal verbs / verb phrases for baseVerb!):
     * Example for "walk": "walk away", "walk out", "walk through", "walk into", "walk off", "walk up to".
     * Example for "take": "take off", "take up", "take over", "take care of", "take after", "take back".
     * Example for "give": "give up", "give in", "give away", "give back", "give out".
     * Example for "have" (or a sentence whose main verb is "have"): "have on", "have over", "have out", "have back", "have to do with", "have a go at".
     * For EACH item include: phrase, meaningEn (easy English meaning), meaningTarget (clear ${targetLangName} meaning), exampleSource (everyday real-life sentence), exampleTarget (${targetLangName} translation).
   - ALSO ALWAYS populate relatedVerbs with 3 closely related action verbs (e.g. for "good": improve, excel, appreciate; for "walk": stroll, stride, wander), AND for EACH relatedVerb ALWAYS include its exact v1, v2, v3, v4, v5 forms plus pattern and targetMeaning in ${targetLangName}.

2. partsOfSpeechForms:
   - ALWAYS include Noun, Verb, Adjective, Adverb (plus Preposition first if applicable like "in", "at", "on").
   - For each available form, include exact word, accurate targetMeaning in ${targetLangName}, brief definition, and detailed exampleSource + exampleTarget. If not available, set available: false, word: "—", brief explanation in targetMeaning.

3. specialUsagePatterns:
   - 3-4 key real-world usage cases / prepositional patterns / collocations with pattern, meaningTarget, exampleSource, exampleTarget.

4. visualUsageScenes (3 vivid real-world scenarios for Animated Video & Image Cards):
   - Choose the best matching animationPreset for each scene from ONLY:
     "park-walk" (outdoor day/walk/park/pleasant weather/stroll),
     "office-typing" (work/type/office/computer/task),
     "spatial-cube" (prepositions in/on/at/under/inside/location),
     "conversation" (talking/kindness/greeting/communication/people),
     "nature-bloom" (beauty/flowers/nature/peace/wonder),
     "motion-run" (movement/travel/running/speed/action),
     "time-cycle" (time/schedule/morning/daily/future),
     "study-desk" (learning/reading/writing/academic/ideas).
   - Provide vivid captionSource (e.g. "It is a nice day for a walk in the park.") and accurate captionTarget, meaningTarget, title, titleTarget, partOfSpeech, accentTone ("blue"|"purple"|"cyan"|"emerald"|"amber"|"rose"), visualKeywords (3 words), highlightWord.

5. synonyms (4 items) & antonyms (3 items) with word, targetMeaning, concise nuance.
6. wordFamily: root, rootTargetMeaning, members (6 related words with word, partOfSpeech, relation, targetMeaning, exampleSource, exampleTarget).
7. breakdown (word-by-word) & examples (4 detailed sentences across Everyday, Professional, Academic, Conversational contexts).`;

    const data = await generateFastJson<Record<string, unknown>>(ai, prompt, {
      type: "object",
      required: [
        "verbFormsSection",
        "partsOfSpeechForms",
        "specialUsagePatterns",
        "visualUsageScenes",
        "synonyms",
        "antonyms",
        "wordFamily",
        "breakdown",
        "examples",
      ],
      properties: {
        verbFormsSection: {
          type: "object",
          required: ["hasVerbForms", "baseVerb", "verbCategory", "note", "isDerivedFromWordFamily", "forms", "phrasalVerbs", "relatedVerbs"],
          properties: {
            hasVerbForms: { type: "boolean" },
            baseVerb: { type: "string" },
            verbCategory: { type: "string" },
            note: { type: "string" },
            isDerivedFromWordFamily: { type: "boolean" },
            forms: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "formLabel",
                  "formCode",
                  "word",
                  "phonetic",
                  "targetMeaning",
                  "usageNote",
                  "exampleSource",
                  "exampleTarget",
                  "isMatchedInput",
                ],
                properties: {
                  formLabel: { type: "string" },
                  formCode: { type: "string" },
                  word: { type: "string" },
                  phonetic: { type: "string" },
                  targetMeaning: { type: "string" },
                  usageNote: { type: "string" },
                  exampleSource: { type: "string" },
                  exampleTarget: { type: "string" },
                  isMatchedInput: { type: "boolean" },
                },
              },
            },
            phrasalVerbs: {
              type: "array",
              items: {
                type: "object",
                required: ["phrase", "meaningEn", "meaningTarget", "exampleSource", "exampleTarget"],
                properties: {
                  phrase: { type: "string" },
                  meaningEn: { type: "string" },
                  meaningTarget: { type: "string" },
                  exampleSource: { type: "string" },
                  exampleTarget: { type: "string" },
                },
              },
            },
            relatedVerbs: {
              type: "array",
              items: {
                type: "object",
                required: ["verb", "pattern", "targetMeaning", "v1", "v2", "v3", "v4", "v5"],
                properties: {
                  verb: { type: "string" },
                  pattern: { type: "string" },
                  targetMeaning: { type: "string" },
                  v1: { type: "string" },
                  v2: { type: "string" },
                  v3: { type: "string" },
                  v4: { type: "string" },
                  v5: { type: "string" },
                },
              },
            },
          },
        },
        partsOfSpeechForms: {
          type: "array",
          items: {
            type: "object",
            required: [
              "partOfSpeech",
              "partOfSpeechTarget",
              "word",
              "available",
              "targetMeaning",
              "definition",
              "exampleSource",
              "exampleTarget",
            ],
            properties: {
              partOfSpeech: { type: "string" },
              partOfSpeechTarget: { type: "string" },
              word: { type: "string" },
              available: { type: "boolean" },
              targetMeaning: { type: "string" },
              definition: { type: "string" },
              exampleSource: { type: "string" },
              exampleTarget: { type: "string" },
            },
          },
        },
        specialUsagePatterns: {
          type: "array",
          items: {
            type: "object",
            required: ["context", "contextTarget", "pattern", "meaningTarget", "exampleSource", "exampleTarget"],
            properties: {
              context: { type: "string" },
              contextTarget: { type: "string" },
              pattern: { type: "string" },
              meaningTarget: { type: "string" },
              exampleSource: { type: "string" },
              exampleTarget: { type: "string" },
            },
          },
        },
        visualUsageScenes: {
          type: "array",
          items: {
            type: "object",
            required: [
              "id",
              "title",
              "titleTarget",
              "partOfSpeech",
              "meaningTarget",
              "captionSource",
              "captionTarget",
              "animationPreset",
              "accentTone",
              "visualKeywords",
              "highlightWord",
            ],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              titleTarget: { type: "string" },
              partOfSpeech: { type: "string" },
              meaningTarget: { type: "string" },
              captionSource: { type: "string" },
              captionTarget: { type: "string" },
              animationPreset: { type: "string" },
              accentTone: { type: "string" },
              visualKeywords: { type: "array", items: { type: "string" } },
              highlightWord: { type: "string" },
            },
          },
        },
        synonyms: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "targetMeaning", "nuance"],
            properties: {
              word: { type: "string" },
              targetMeaning: { type: "string" },
              nuance: { type: "string" },
            },
          },
        },
        antonyms: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "targetMeaning", "nuance"],
            properties: {
              word: { type: "string" },
              targetMeaning: { type: "string" },
              nuance: { type: "string" },
            },
          },
        },
        wordFamily: {
          type: "object",
          required: ["root", "rootTargetMeaning", "members"],
          properties: {
            root: { type: "string" },
            rootTargetMeaning: { type: "string" },
            members: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "word",
                  "partOfSpeech",
                  "relation",
                  "targetMeaning",
                  "exampleSource",
                  "exampleTarget",
                ],
                properties: {
                  word: { type: "string" },
                  partOfSpeech: { type: "string" },
                  relation: { type: "string" },
                  targetMeaning: { type: "string" },
                  exampleSource: { type: "string" },
                  exampleTarget: { type: "string" },
                },
              },
            },
          },
        },
        breakdown: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "meaning", "pos", "posTarget"],
            properties: {
              word: { type: "string" },
              meaning: { type: "string" },
              pos: { type: "string" },
              posTarget: { type: "string" },
            },
          },
        },
        examples: {
          type: "array",
          items: {
            type: "object",
            required: ["context", "en", "target"],
            properties: {
              context: { type: "string" },
              en: { type: "string" },
              target: { type: "string" },
            },
          },
        },
      },
    });

    setCache(cacheKey, data);
    return res.json(data);
  } catch (error: unknown) {
    console.error("Details translation error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Could not load detailed word analysis.") });
  }
});

// ============================================================================
// DICTIONARY LOOKUP (FAST + ULTRA-DETAILED + CACHED)
// ============================================================================
app.post("/api/dictionary", async (req, res) => {
  try {
    const word = typeof req.body?.word === "string" ? req.body.word.trim() : "";
    if (!word) return res.status(400).json({ error: "Word is required." });
    if (word.length > 100) return res.status(400).json({ error: "Word must be 100 characters or fewer." });

    const cacheKey = `dict-v2::${word.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const prompt = `Provide an editorial bilingual (English + Bengali বাংলা) dictionary profile for ${JSON.stringify(word)}.
Return JSON with:
- word, phonetic (US IPA), phoneticUk (UK IPA), partOfSpeech, partOfSpeechBn (e.g. বিশেষ্য / ক্রিয়া / বিশেষণ), banglaMeaning (rich Bengali meaning)
- definitions: 3 distinct senses with sense (English), bnSense (Bengali), usageCase (specific real-life context/use case where this sense is used)
- verbForms: if a verb or has a derived verb, array of V1-V5 objects (code, form, bnMeaning); otherwise empty array []
- phrasalVerbs: if a verb or has a derived verb, 5 to 6 common phrasal verbs / verb phrases (e.g. "walk away", "walk out", "take off", "give up") with phrase, meaningEn, bnMeaning, exampleEn, exampleBn; otherwise empty array []
- collocations: 4 common real-life collocations/phrases with phrase and bnMeaning
- wordFamily: 5 related words with word, pos, bnMeaning
- synonyms: 4 items with word and bnMeaning
- antonyms: 3 items with word and bnMeaning
- examples: 3 rich sentences with context (Everyday/Formal/Academic), en, bn
- grammarPattern: clear grammatical usage pattern.`;

    const data = await generateFastJson(ai, prompt, {
      type: "object",
      required: [
        "word",
        "phonetic",
        "phoneticUk",
        "partOfSpeech",
        "partOfSpeechBn",
        "banglaMeaning",
        "definitions",
        "verbForms",
        "phrasalVerbs",
        "collocations",
        "wordFamily",
        "synonyms",
        "antonyms",
        "examples",
        "grammarPattern",
      ],
      properties: {
        word: { type: "string" },
        phonetic: { type: "string" },
        phoneticUk: { type: "string" },
        partOfSpeech: { type: "string" },
        partOfSpeechBn: { type: "string" },
        banglaMeaning: { type: "string" },
        definitions: {
          type: "array",
          items: {
            type: "object",
            required: ["sense", "bnSense", "usageCase"],
            properties: {
              sense: { type: "string" },
              bnSense: { type: "string" },
              usageCase: { type: "string" },
            },
          },
        },
        verbForms: {
          type: "array",
          items: {
            type: "object",
            required: ["code", "form", "bnMeaning"],
            properties: {
              code: { type: "string" },
              form: { type: "string" },
              bnMeaning: { type: "string" },
            },
          },
        },
        phrasalVerbs: {
          type: "array",
          items: {
            type: "object",
            required: ["phrase", "meaningEn", "bnMeaning", "exampleEn", "exampleBn"],
            properties: {
              phrase: { type: "string" },
              meaningEn: { type: "string" },
              bnMeaning: { type: "string" },
              exampleEn: { type: "string" },
              exampleBn: { type: "string" },
            },
          },
        },
        collocations: {
          type: "array",
          items: {
            type: "object",
            required: ["phrase", "bnMeaning"],
            properties: {
              phrase: { type: "string" },
              bnMeaning: { type: "string" },
            },
          },
        },
        wordFamily: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "pos", "bnMeaning"],
            properties: {
              word: { type: "string" },
              pos: { type: "string" },
              bnMeaning: { type: "string" },
            },
          },
        },
        synonyms: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "bnMeaning"],
            properties: {
              word: { type: "string" },
              bnMeaning: { type: "string" },
            },
          },
        },
        antonyms: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "bnMeaning"],
            properties: {
              word: { type: "string" },
              bnMeaning: { type: "string" },
            },
          },
        },
        examples: {
          type: "array",
          items: {
            type: "object",
            required: ["context", "en", "bn"],
            properties: {
              context: { type: "string" },
              en: { type: "string" },
              bn: { type: "string" },
            },
          },
        },
        grammarPattern: { type: "string" },
      },
    });

    setCache(cacheKey, data);
    return res.json(data);
  } catch (error: unknown) {
    console.error("Dictionary error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Dictionary lookup failed.") });
  }
});

// ============================================================================
// GRAMMAR ANALYZER (FAST + CACHED)
// ============================================================================
app.post("/api/grammar", async (req, res) => {
  try {
    const sentence = typeof req.body?.sentence === "string" ? req.body.sentence.trim() : "";
    if (!sentence) return res.status(400).json({ error: "Sentence is required." });
    if (sentence.length > 2000) return res.status(400).json({ error: "Sentence exceeds maximum length of 2,000 characters." });

    const cacheKey = `grammar::${sentence.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const data = await generateFastJson(
      ai,
      `Analyze the grammar of this sentence: ${JSON.stringify(sentence)}.
Return JSON with:
- original (string)
- corrected (grammatically polished string)
- banglaTranslation (natural Bengali translation)
- tense (string)
- structure (sentence pattern string)
- analysis (array of objects for each word/token with: token, pos, role, bnMeaning)
- explanation (clear explanation in English and Bengali)`,
      {
        type: "object",
        required: ["original", "corrected", "banglaTranslation", "tense", "structure", "analysis", "explanation"],
        properties: {
          original: { type: "string" },
          corrected: { type: "string" },
          banglaTranslation: { type: "string" },
          tense: { type: "string" },
          structure: { type: "string" },
          analysis: {
            type: "array",
            items: {
              type: "object",
              required: ["token", "pos", "role", "bnMeaning"],
              properties: {
                token: { type: "string" },
                pos: { type: "string" },
                role: { type: "string" },
                bnMeaning: { type: "string" },
              },
            },
          },
          explanation: { type: "string" },
        },
      }
    );

    setCache(cacheKey, data);
    return res.json(data);
  } catch (error: unknown) {
    console.error("Grammar analysis error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Grammar analysis failed.") });
  }
});

// ============================================================================
// WORD FAMILY GRAPH (FAST + CACHED)
// ============================================================================
app.post("/api/word-family", async (req, res) => {
  try {
    const rootWord = typeof req.body?.rootWord === "string" ? req.body.rootWord.trim() : "";
    if (!rootWord) return res.status(400).json({ error: "Root word is required." });
    if (rootWord.length > 100) return res.status(400).json({ error: "Root word must be 100 characters or fewer." });

    const cacheKey = `family::${rootWord.toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const data = await generateFastJson(
      ai,
      `Generate a word family network of 6 to 8 related English words derived from ${JSON.stringify(rootWord)}.
Return JSON with:
- root: the base word
- rootMeaningBn: Bengali meaning of root word
- relations: array of 6-8 objects with word, relation (Noun/Verb/Adjective/Adverb/Compound/Prefix), meaning (concise English & Bengali meaning).`,
      {
        type: "object",
        required: ["root", "rootMeaningBn", "relations"],
        properties: {
          root: { type: "string" },
          rootMeaningBn: { type: "string" },
          relations: {
            type: "array",
            items: {
              type: "object",
              required: ["word", "relation", "meaning"],
              properties: {
                word: { type: "string" },
                relation: { type: "string" },
                meaning: { type: "string" },
              },
            },
          },
        },
      }
    );

    setCache(cacheKey, data);
    return res.json(data);
  } catch (error: unknown) {
    console.error("Word family error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Word family expansion failed.") });
  }
});

// ============================================================================
// IELTS STORYBOOK STUDIO (12 GENRES x 20 / 50 / 100 / 500 WORDS)
// ============================================================================
const STORY_GENRES = [
  { id: "daily-life", label: "Daily Life Story", emoji: "🌿", bandTag: "Everyday IELTS", preset: "park-walk", tone: "emerald" },
  { id: "fantasy", label: "Fantasy Adventure", emoji: "🧙", bandTag: "Illustrated Tale", preset: "fantasy-castle", tone: "purple" },
  { id: "drama", label: "Emotional Drama", emoji: "🎭", bandTag: "Expressive Narrative", preset: "drama-stage", tone: "rose" },
  { id: "ielts-speaking", label: "IELTS Speaking Dialogue", emoji: "💬", bandTag: "IELTS Speaking 8.0+", preset: "conversation", tone: "blue" },
  { id: "ielts-academic", label: "IELTS Academic Passage", emoji: "🎓", bandTag: "IELTS Reading 8.0+", preset: "study-desk", tone: "cyan" },
  { id: "ielts-writing", label: "IELTS Writing Task 2", emoji: "✍️", bandTag: "IELTS Writing 8.5", preset: "office-typing", tone: "blue" },
  { id: "travel-diary", label: "Travel & Culture Diary", emoji: "🌍", bandTag: "Descriptive Essay", preset: "travel-voyage", tone: "amber" },
  { id: "workplace", label: "Workplace & Career", emoji: "💼", bandTag: "Professional English", preset: "office-typing", tone: "cyan" },
  { id: "mystery", label: "Mystery & Suspense", emoji: "🔍", bandTag: "Creative Storytelling", preset: "drama-stage", tone: "purple" },
  { id: "science-tech", label: "Science & Tech Summary", emoji: "💡", bandTag: "Academic Summary", preset: "spatial-cube", tone: "cyan" },
  { id: "moral-fable", label: "Picture Book Fable", emoji: "📖", bandTag: "Illustrated Storybook", preset: "nature-bloom", tone: "emerald" },
  { id: "grammar-action", label: "Grammar in Action", emoji: "⚡", bandTag: "POS & Tense Mastery", preset: "time-cycle", tone: "amber" },
] as const;

app.post("/api/stories", async (req, res) => {
  try {
    const word = typeof req.body?.word === "string" ? req.body.word.trim() : "";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim() : "bn";
    const rawCount = Number(req.body?.wordCount);
    const wordCount: 20 | 50 | 100 | 500 =
      rawCount === 20 || rawCount === 50 || rawCount === 100 || rawCount === 500 ? rawCount : 20;
    const mode = req.body?.mode === "single" ? "single" : "library";
    const genreId = typeof req.body?.genreId === "string" ? req.body.genreId.trim() : "daily-life";

    if (!word) return res.status(400).json({ error: "Word is required." });
    if (word.length > 120) return res.status(400).json({ error: "Word is too long for story generation." });

    const cacheKey = `stories::${mode}::${word.toLowerCase()}::${targetLang}::${wordCount}::${mode === "single" ? genreId : "all12"}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const targetLangName = getLangDisplayName(targetLang);

    const storyItemSchema = {
      type: "object",
      required: [
        "genreId",
        "genreLabel",
        "emoji",
        "bandTag",
        "title",
        "titleTarget",
        "wordCountTarget",
        "animationPreset",
        "accentTone",
        "storySource",
        "storyTarget",
        "ieltsTip",
        "keyVocab",
      ],
      properties: {
        genreId: { type: "string" },
        genreLabel: { type: "string" },
        emoji: { type: "string" },
        bandTag: { type: "string" },
        title: { type: "string" },
        titleTarget: { type: "string" },
        wordCountTarget: { type: "integer" },
        animationPreset: { type: "string" },
        accentTone: { type: "string" },
        storySource: { type: "string" },
        storyTarget: { type: "string" },
        ieltsTip: { type: "string" },
        keyVocab: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "pos", "meaningTarget"],
            properties: {
              word: { type: "string" },
              pos: { type: "string" },
              meaningTarget: { type: "string" },
            },
          },
        },
      },
    };

    if (mode === "single") {
      const selectedGenre = STORY_GENRES.find((g) => g.id === genreId) || STORY_GENRES[0];
      const lengthGuidance =
        wordCount === 20
          ? "STRICTLY around 20-26 English words (2 crisp sentences)."
          : wordCount === 50
            ? "STRICTLY around 50-60 English words (3-5 vivid sentences)."
            : wordCount === 100
              ? "STRICTLY around 95-115 English words (1-2 engaging paragraphs)."
              : "STRICTLY around 440-520 English words (4-6 richly developed paragraphs with clear storybook pacing, dialogue or IELTS-grade structure).";

      const prompt = `You are an IELTS Band 8.5 educator & illustrated 3D storybook author.
Write ONE captivating, crystal-clear English ${selectedGenre.label} (${selectedGenre.bandTag}) that naturally uses the target word ${JSON.stringify(word)} (and its natural forms/collocations) multiple times!
Target length for storySource: ${lengthGuidance}
Genre details to preserve exactly:
- genreId: ${JSON.stringify(selectedGenre.id)}
- genreLabel: ${JSON.stringify(selectedGenre.label)}
- emoji: ${JSON.stringify(selectedGenre.emoji)}
- bandTag: ${JSON.stringify(selectedGenre.bandTag)}
- animationPreset: ${JSON.stringify(selectedGenre.preset)}
- accentTone: ${JSON.stringify(selectedGenre.tone)}
- wordCountTarget: ${wordCount}

Requirements:
- Make it feel like a vivid illustrated storybook or authentic IELTS learning passage (include 2-4 tasteful expressive emojis inline only for storybook genres, keep IELTS Academic/Writing clean and academic).
- storyTarget MUST be a natural, complete ${targetLangName} translation of storySource.
- titleTarget and every keyVocab.meaningTarget MUST be in natural ${targetLangName}.
- ieltsTip: 1 practical IELTS Speaking/Writing tip on using ${JSON.stringify(word)} naturally for Band 8+.
- keyVocab: 4 high-value words/collocations from the story with pos and meaningTarget.`;

      const story = await generateFastJson<Record<string, unknown>>(ai, prompt, storyItemSchema);
      const responseObj = { word, targetLang, wordCount, stories: [story] };
      setCache(cacheKey, responseObj);
      return res.json(responseObj);
    }

    // LIBRARY MODE: Generate all 12 distinct genres in one fast structured batch (ideal for 20-word or 50-word full shelf)
    const batchWordCount: 20 | 50 = wordCount === 50 ? 50 : 20;
    const genreListPrompt = STORY_GENRES.map(
      (g, i) =>
        `${i + 1}. genreId="${g.id}", genreLabel="${g.label}", emoji="${g.emoji}", bandTag="${g.bandTag}", animationPreset="${g.preset}", accentTone="${g.tone}"`
    ).join("\n");

    const prompt = `You are an IELTS Band 8.5 educator & illustrated 3D storybook author.
Generate ALL 12 distinct illustrated micro-stories / IELTS scenarios using the target word ${JSON.stringify(word)} naturally in EVERY single one!
Each storySource MUST be ${batchWordCount === 20 ? "around 20-26 English words (1-2 vivid sentences)" : "around 48-58 English words (3-4 vivid sentences)"}.
Every storyTarget, titleTarget, and keyVocab.meaningTarget MUST be in natural ${targetLangName}.

Generate EXACTLY these 12 stories in order, preserving their exact genreId, genreLabel, emoji, bandTag, animationPreset, and accentTone:
${genreListPrompt}

Keep every story engaging, varied, and directly useful for an IELTS learner mastering ${JSON.stringify(word)}. Include 3 keyVocab items and a short ieltsTip per story.`;

    const data = await generateFastJson<{ stories: Record<string, unknown>[] }>(ai, prompt, {
      type: "object",
      required: ["stories"],
      properties: {
        stories: {
          type: "array",
          items: storyItemSchema,
        },
      },
    });

    const responseObj = {
      word,
      targetLang,
      wordCount: batchWordCount,
      stories: data.stories || [],
    };
    setCache(cacheKey, responseObj);
    return res.json(responseObj);
  } catch (error: unknown) {
    console.error("Stories generation error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Could not generate stories right now.") });
  }
});

// ============================================================================
// INTERACTIVE 3D MARK-TO-INSPECT POPUP (WORD OR FULL SENTENCE BREAKDOWN)
// ============================================================================
app.post("/api/selection-inspect", async (req, res) => {
  try {
    const selectedText = typeof req.body?.selectedText === "string" ? req.body.selectedText.trim() : "";
    const contextSentence = typeof req.body?.contextSentence === "string" ? req.body.contextSentence.trim().slice(0, 600) : "";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim() : "bn";

    if (!selectedText) return res.status(400).json({ error: "Selected text is required." });
    if (selectedText.length > 600) return res.status(400).json({ error: "Please select 600 characters or fewer." });

    const cacheKey = `inspect::${targetLang}::${selectedText.toLowerCase()}::${contextSentence.slice(0, 120).toLowerCase()}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
    }

    const targetLangName = getLangDisplayName(targetLang);
    const wordTokensCount = selectedText.split(/\s+/).filter(Boolean).length;
    const inferredMode = wordTokensCount <= 1 ? "word" : "sentence";

    const prompt = `Inspect the user-highlighted English text ${JSON.stringify(selectedText)}${
      contextSentence ? ` (from context: ${JSON.stringify(contextSentence)})` : ""
    } and translate/explain it in ${targetLangName}.
Detected mode: "${inferredMode}".

Return accurate JSON:
- mode: "${inferredMode}"
- selectedText: ${JSON.stringify(selectedText)}
- targetLang: ${JSON.stringify(targetLang)}
- translation: natural, accurate ${targetLangName} translation of the highlighted word or full sentence
- phonetic: US IPA (for single word; short pronunciation hint or "" for long sentence)
- partOfSpeech: for a word, its exact POS in context (e.g. "Verb", "Noun", "Adjective", "Adverb", "Preposition"); for a sentence, its grammatical type (e.g. "Complex Sentence · Past Simple")
- partOfSpeechTarget: ${targetLangName} label for partOfSpeech
- verbForm: for a verb, exact form e.g. "V2 (Past Simple)" / "V4 (Present Participle)"; if noun/adj/adv with root verb, e.g. "Noun (Root Verb: attract)"; for a sentence, main verb tense e.g. "Past Simple + Infinitive"
- baseVerb: base V1 verb if verb or derived from verb, else ""
- grammarNote: crisp 1-sentence grammar explanation in English + ${targetLangName}
- ieltsUsageNote: 1 short IELTS tip or nuance
- quickVerbForms: if single word is a verb OR has a root verb (like attractiveness -> attract), return all 5 objects [{code:"V1", form:"...", targetMeaning:"..."}, ... V5]; otherwise return []
- tokens: if mode is "sentence" (or phrase with 2+ words), break down EVERY meaningful word in selectedText (up to 18 words) in order with: word, pos (Noun/Verb/Adjective/Adverb/Preposition/Pronoun/Article/Conjunction), posTarget (${targetLangName}), verbForm (e.g. "V2 Past" if verb, else "—"), baseVerb (if verb else ""), meaningTarget (exact ${targetLangName} meaning of that word in context). If mode is "word", return 1 token entry for that word.`;

    const data = await generateFastJson<Record<string, unknown>>(ai, prompt, {
      type: "object",
      required: [
        "mode",
        "selectedText",
        "targetLang",
        "translation",
        "phonetic",
        "partOfSpeech",
        "partOfSpeechTarget",
        "verbForm",
        "baseVerb",
        "grammarNote",
        "ieltsUsageNote",
        "quickVerbForms",
        "tokens",
      ],
      properties: {
        mode: { type: "string" },
        selectedText: { type: "string" },
        targetLang: { type: "string" },
        translation: { type: "string" },
        phonetic: { type: "string" },
        partOfSpeech: { type: "string" },
        partOfSpeechTarget: { type: "string" },
        verbForm: { type: "string" },
        baseVerb: { type: "string" },
        grammarNote: { type: "string" },
        ieltsUsageNote: { type: "string" },
        quickVerbForms: {
          type: "array",
          items: {
            type: "object",
            required: ["code", "form", "targetMeaning"],
            properties: {
              code: { type: "string" },
              form: { type: "string" },
              targetMeaning: { type: "string" },
            },
          },
        },
        tokens: {
          type: "array",
          items: {
            type: "object",
            required: ["word", "pos", "posTarget", "verbForm", "baseVerb", "meaningTarget"],
            properties: {
              word: { type: "string" },
              pos: { type: "string" },
              posTarget: { type: "string" },
              verbForm: { type: "string" },
              baseVerb: { type: "string" },
              meaningTarget: { type: "string" },
            },
          },
        },
      },
    });

    setCache(cacheKey, data);
    return res.json(data);
  } catch (error: unknown) {
    console.error("Selection inspect error:", error);
    return res.status(500).json({ error: getErrorMessage(error, "Could not inspect the selected text.") });
  }
});

// ============================================================================
// UNIVERSAL BACKEND NEURAL TTS (BENGALI & 100+ LANGUAGES FALLBACK)
// ============================================================================
app.post("/api/tts", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const lang = typeof req.body?.lang === "string" ? req.body.lang.trim() : "en-US";
    const voice = typeof req.body?.voice === "string" && ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"].includes(req.body.voice)
      ? req.body.voice
      : "Kore";
    const slow = Boolean(req.body?.slow);

    if (!text) return res.status(400).json({ error: "Text is required for speech." });
    if (text.length > 1200) return res.status(400).json({ error: "Text is too long for speech synthesis (max 1,200 chars)." });

    const bcp47 = getSpeechCodeForLang(lang);
    const cacheKey = `tts-v1::${bcp47}::${voice}::${slow ? "slow" : "norm"}::${text}`;
    const cached = apiCache.get(cacheKey);
    if (cached) return res.json(cached);

    const audioAi = getAudioGeminiClient();
    if (!audioAi) {
      return res.status(503).json({ error: "Gemini API key is not configured." });
    }

    const result = await runCoalesced(cacheKey, async () => {
      const styleNote = slow
        ? "Speak very slowly, gently, and clearly at 0.65x pace so a language learner can hear every single syllable."
        : "Speak clearly, warmly, and naturally with authentic native pronunciation.";

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style: styleNote,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: bcp47,
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error("No audio generated by TTS model.");
      }

      return {
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        lang: bcp47,
      };
    });

    return res.json(result);
  } catch (error: unknown) {
    console.error("Backend TTS error:", error);
    return res
      .status(isQuotaOrRateLimitError(error) ? 429 : 500)
      .json({ error: getErrorMessage(error, "Could not synthesize speech.") });
  }
});

// ============================================================================
// UNIVERSAL BACKEND SPEECH-TO-TEXT (BENGALI & 100+ LANGUAGES TRANSCRIBE)
// ============================================================================
app.post("/api/stt", async (req, res) => {
  try {
    const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64.trim() : "";
    const mimeType = typeof req.body?.mimeType === "string" && req.body.mimeType.startsWith("audio/")
      ? req.body.mimeType
      : "audio/webm";
    const langHint = typeof req.body?.langHint === "string" ? req.body.langHint.trim() : "auto";

    if (!audioBase64) return res.status(400).json({ error: "Audio data is required." });

    const audioAi = getAudioGeminiClient();
    if (!audioAi) {
      return res.status(503).json({ error: "Gemini API key is not configured." });
    }

    const hintName = langHint && langHint !== "auto" ? getLangDisplayName(langHint) : "the spoken language (including Bengali বাংলা or English)";
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: "text",
          text: `Transcribe this spoken audio accurately in its original script (${hintName}). Return ONLY the clean transcribed text without timestamps or extra commentary.`,
        },
      ],
      store: false,
    });

    const transcript = (interaction.output_text || "").trim();
    return res.json({ transcript, langHint });
  } catch (error: unknown) {
    console.error("Backend STT error:", error);
    return res
      .status(isQuotaOrRateLimitError(error) ? 429 : 500)
      .json({ error: getErrorMessage(error, "Could not transcribe audio.") });
  }
});

// ============================================================================
// DROP-TO-PRISM MULTIMODAL IMAGE & DOCUMENT TRANSLATION (GEMINI VISION)
// ============================================================================
app.post("/api/translate/vision", async (req, res) => {
  try {
    const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
    const mimeType = typeof req.body?.mimeType === "string" && req.body.mimeType.startsWith("image/")
      ? req.body.mimeType
      : "image/jpeg";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim() : "bn";
    const contextScene = typeof req.body?.contextScene === "string" ? req.body.contextScene.trim() : "Everyday";

    if (!imageBase64) return res.status(400).json({ error: "Image data is required." });

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: "Gemini API key is not configured." });
    }

    const targetLangName = getLangDisplayName(targetLang);
    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: [
        {
          type: "image",
          mime_type: mimeType,
          data: imageBase64,
        },
        {
          type: "text",
          text: `Read ALL visible text from this image (photo, screenshot, menu, sign, or document), detect its source language, and translate it accurately into ${targetLangName} (context: ${contextScene}).
Return JSON with:
- extractedText: exact extracted text preserving line breaks
- detectedLangCode: ISO code (e.g. "en", "bn", "ja", "ar", "es")
- detectedLangName: human-readable language name (e.g. "Japanese (日本語)")
- translatedText: complete, natural translation in ${targetLangName}
- contextSummaryBn: 1 short helpful Bengali summary of what this image/document is about.`,
        },
      ],
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          required: [
            "extractedText",
            "detectedLangCode",
            "detectedLangName",
            "translatedText",
            "contextSummaryBn",
          ],
          properties: {
            extractedText: { type: "string" },
            detectedLangCode: { type: "string" },
            detectedLangName: { type: "string" },
            translatedText: { type: "string" },
            contextSummaryBn: { type: "string" },
          },
        },
      },
    });

    const parsed = parseJsonResponse<Record<string, unknown>>(interaction.output_text);
    return res.json(parsed);
  } catch (error: unknown) {
    console.error("Vision translation error:", error);
    return res
      .status(isQuotaOrRateLimitError(error) ? 429 : 500)
      .json({ error: getErrorMessage(error, "Could not extract and translate text from image.") });
  }
});

// Always return JSON for unknown /api routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Vite middleware for development
if (process.env.NODE_ENV !== "production") {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== "true" },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.resolve(__dirname, "dist")));
  app.get("*", (_req, res) => {
    res.sendFile(path.resolve(__dirname, "dist", "index.html"));
  });
}

const port = Number(process.env.PORT) || 3000;
app.listen(port, "0.0.0.0", () => {
  console.log(`Aurora3D Translator server running on http://0.0.0.0:${port}`);
});
