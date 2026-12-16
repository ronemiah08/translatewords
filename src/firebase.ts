import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export interface SavedPhraseRecord {
  id: string;
  text: string;
  normalizedText: string;
  translatedText: string;
  englishText?: string;
  bengaliText?: string;
  sourceLang: string;
  targetLang: string;
  entryType: 'Translation' | 'Dictionary' | 'Grammar' | 'Banglish';
  isBanglish: boolean;
  usageCount: number;
  updatedAtMs: number;
}

export interface SavedVocabRecord {
  id: string;
  word: string;
  pos: string;
  meaning: string;
  example: string;
  createdAtMs: number;
}

// Deterministic safe Firestore document ID (matches ^[a-zA-Z0-9_\-]+$, max 128 chars)
export function makeSafeDocId(prefix: string, seed: string): string {
  let hash = 2166136261;
  const input = seed.trim().toLowerCase();
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const slug = input
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `${prefix}_${slug || 'item'}_${hex}`.slice(0, 120);
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function fetchUserPhrases(uid: string): Promise<SavedPhraseRecord[]> {
  const path = 'userPhrases';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.updatedAt as Timestamp | undefined;
      return {
        id: d.id,
        text: String(data.text || ''),
        normalizedText: String(data.normalizedText || ''),
        translatedText: String(data.translatedText || ''),
        englishText: typeof data.englishText === 'string' ? data.englishText : '',
        bengaliText: typeof data.bengaliText === 'string' ? data.bengaliText : '',
        sourceLang: String(data.sourceLang || 'en'),
        targetLang: String(data.targetLang || 'bn'),
        entryType: (data.entryType as SavedPhraseRecord['entryType']) || 'Translation',
        isBanglish: Boolean(data.isBanglish),
        usageCount: typeof data.usageCount === 'number' ? data.usageCount : 1,
        updatedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const qFallback = query(collection(db, path), where('ownerId', '==', uid), limit(120));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.updatedAt as Timestamp | undefined;
          return {
            id: d.id,
            text: String(data.text || ''),
            normalizedText: String(data.normalizedText || ''),
            translatedText: String(data.translatedText || ''),
            englishText: typeof data.englishText === 'string' ? data.englishText : '',
            bengaliText: typeof data.bengaliText === 'string' ? data.bengaliText : '',
            sourceLang: String(data.sourceLang || 'en'),
            targetLang: String(data.targetLang || 'bn'),
            entryType: (data.entryType as SavedPhraseRecord['entryType']) || 'Translation',
            isBanglish: Boolean(data.isBanglish),
            usageCount: typeof data.usageCount === 'number' ? data.usageCount : 1,
            updatedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function saveUserPhraseToDb(
  uid: string,
  record: Omit<SavedPhraseRecord, 'id' | 'updatedAtMs'>,
  existingRecord?: SavedPhraseRecord
): Promise<string> {
  const normalized = record.text.trim().toLowerCase().slice(0, 500);
  const docId = makeSafeDocId(`p_${uid.slice(0, 10)}`, normalized);
  const path = `userPhrases/${docId}`;
  const ref = doc(db, 'userPhrases', docId);

  // Strict blueprint volumetric sanitization
  const payload = {
    ownerId: uid.slice(0, 128),
    text: record.text.trim().slice(0, 500),
    normalizedText: normalized,
    translatedText: (record.translatedText || '').slice(0, 1000),
    englishText: (record.englishText || '').slice(0, 1000),
    bengaliText: (record.bengaliText || '').slice(0, 1000),
    sourceLang: (record.sourceLang || 'en').slice(0, 16),
    targetLang: (record.targetLang || 'bn').slice(0, 16),
    entryType: record.entryType,
    isBanglish: Boolean(record.isBanglish),
    usageCount: Math.min(100000, Math.max(1, (existingRecord?.usageCount ?? 0) + 1)),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingRecord) {
      await setDoc(ref, payload, { merge: true });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserPhraseFromDb(docId: string): Promise<void> {
  const path = `userPhrases/${docId}`;
  try {
    await deleteDoc(doc(db, 'userPhrases', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSavedVocabFromDb(uid: string): Promise<SavedVocabRecord[]> {
  const path = 'savedVocab';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          word: String(data.word || ''),
          pos: String(data.pos || 'Word'),
          meaning: String(data.meaning || ''),
          example: String(data.example || ''),
          createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveVocabCardToDb(
  uid: string,
  card: { word: string; pos: string; meaning: string; example: string }
): Promise<string> {
  const docId = makeSafeDocId(`v_${uid.slice(0, 10)}`, card.word);
  const path = `savedVocab/${docId}`;
  try {
    await setDoc(doc(db, 'savedVocab', docId), {
      ownerId: uid.slice(0, 128),
      word: card.word.trim().slice(0, 120),
      pos: (card.pos || 'Word').trim().slice(0, 60),
      meaning: card.meaning.trim().slice(0, 300),
      example: (card.example || '').trim().slice(0, 400),
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteVocabCardFromDb(docId: string): Promise<void> {
  const path = `savedVocab/${docId}`;
  try {
    await deleteDoc(doc(db, 'savedVocab', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
