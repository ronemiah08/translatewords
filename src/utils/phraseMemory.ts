import type { SavedPhraseRecord } from '../firebase';

const LOCAL_PHRASES_KEY = 'aurora3d_saved_phrases_v1';
const LOCAL_VOCAB_KEY = 'aurora3d_saved_vocab_v1';

export interface LocalVocabCard {
  id: string;
  word: string;
  pos: string;
  meaning: string;
  example: string;
  isUserSaved?: boolean;
}

export function loadLocalPhrases(): SavedPhraseRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_PHRASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPhraseRecord[];
    return Array.isArray(parsed) ? parsed.slice(0, 150) : [];
  } catch {
    return [];
  }
}

export function persistLocalPhrases(records: SavedPhraseRecord[]): void {
  try {
    localStorage.setItem(LOCAL_PHRASES_KEY, JSON.stringify(records.slice(0, 150)));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalSavedVocab(): LocalVocabCard[] {
  try {
    const raw = localStorage.getItem(LOCAL_VOCAB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalVocabCard[];
    return Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch {
    return [];
  }
}

export function persistLocalSavedVocab(cards: LocalVocabCard[]): void {
  try {
    localStorage.setItem(LOCAL_VOCAB_KEY, JSON.stringify(cards.slice(0, 100)));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Ranks saved user phrases against what the user is currently typing.
 * Example: if user saved "I am Rony" and "I am a student", typing "i am" or "student"
 * immediately surfaces both at the top of the autocomplete dropdown.
 */
export function matchSavedPhrases(
  query: string,
  savedPhrases: SavedPhraseRecord[],
  maxResults = 5
): SavedPhraseRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    // Show top most-recent / most-used saved phrases when input is focused
    return [...savedPhrases]
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, maxResults);
  }

  const qTokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: SavedPhraseRecord; score: number }> = [];

  for (const item of savedPhrases) {
    const norm = (item.normalizedText || item.text || '').toLowerCase();
    const trans = (item.translatedText || '').toLowerCase();
    const eng = (item.englishText || '').toLowerCase();
    const bn = (item.bengaliText || '').toLowerCase();

    if (!norm || norm === q) continue;

    let score = 0;
    if (norm.startsWith(q)) {
      score += 120;
    } else if (norm.includes(` ${q}`) || norm.includes(q)) {
      score += 75;
    } else if (eng.startsWith(q) || eng.includes(q) || trans.includes(q) || bn.includes(q)) {
      score += 50;
    } else if (qTokens.length > 0) {
      let matchedTokens = 0;
      for (const tok of qTokens) {
        if (norm.includes(tok) || eng.includes(tok)) matchedTokens++;
      }
      if (matchedTokens > 0) {
        score += (matchedTokens / qTokens.length) * 55;
      }
    }

    if (score > 0) {
      // Boost frequently used & recent phrases
      score += Math.min(20, (item.usageCount || 1) * 3);
      scored.push({ item, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || b.item.updatedAtMs - a.item.updatedAtMs)
    .slice(0, maxResults)
    .map((s) => s.item);
}

const BANGLISH_MARKERS = new Set([
  'ami', 'tumi', 'tui', 'apni', 'amra', 'tomra', 'amar', 'tomar', 'tader', 'amader',
  'kemon', 'acho', 'achen', 'achi', 'khabo', 'kheyechi', 'jabo', 'jacchi', 'korbo', 'korchi',
  'korte', 'hobe', 'hocche', 'hoyeche', 'bhalo', 'valo', 'kharap', 'onek', 'khub', 'ektu',
  'ekjon', 'ajke', 'kalke', 'ekhon', 'kothay', 'keno', 'kivabe', 'ki', 'kisu', 'kichu',
  'bhat', 'vat', 'pani', 'bari', 'basha', 'skul', 'chhatro', 'bondhu', 'bhai', 'vai',
  'apu', 'ma', 'baba', 'naam', 'nam', 'desh', 'bangladesh', 'dhaka', 'brishti', 'gorom',
  'thanda', 'sundor', 'shokal', 'rat', 'bikal', 'taka', 'koto', 'dorkar', 'lagbe', 'chai',
  'parbo', 'parina', 'jani', 'janina', 'bujhi', 'bujhina', 'dekhbo', 'shunbo', 'bolbo',
  'bolo', 'ascho', 'eso', 'jao', 'koro', 'nao', 'dao', 'hoye', 'theke', 'jonno', 'sathe',
]);

export function looksLikeBanglish(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned || /[\u0980-\u09FF]/.test(cleaned)) return false;
  const words = cleaned.replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  let hits = 0;
  for (const w of words) {
    if (BANGLISH_MARKERS.has(w)) hits++;
  }
  return hits >= 1 && (words.length <= 2 ? hits >= 1 : hits / words.length >= 0.25);
}
