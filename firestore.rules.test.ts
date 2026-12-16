/**
 * Phase 0 Dirty Dozen Security Test Specification for Aurora3D Firestore Rules.
 * Verifies every adversarial payload is rejected by firestore.rules.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'users' | 'userPhrases' | 'savedVocab';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on userPhrases',
    collection: 'userPhrases',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { auth: null, docId: 'phrase_1' },
  },
  {
    id: 2,
    name: 'Unverified email create on userPhrases',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { email_verified: false, ownerId: 'userA', text: 'I am a student' },
  },
  {
    id: 3,
    name: 'Cross-user get on another user phrase',
    collection: 'userPhrases',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userB', existingOwnerId: 'userA' },
  },
  {
    id: 4,
    name: 'Unfiltered list query on userPhrases',
    collection: 'userPhrases',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userB', resourceOwnerId: 'userA' },
  },
  {
    id: 5,
    name: 'Owner identity spoofing on create',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userA', ownerId: 'userB', text: 'spoofed' },
  },
  {
    id: 6,
    name: 'Shadow ghost field injection on create',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userA', ownerId: 'userA', text: 'hello', isAdmin: true },
  },
  {
    id: 7,
    name: 'Invalid path document ID poisoning',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { docId: '../bad$id!@#', ownerId: 'userA' },
  },
  {
    id: 8,
    name: 'Oversized text exceeding 500 char blueprint limit',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'userA', text: 'a'.repeat(501) },
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp instead of request.time',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 10,
    name: 'Mutating immutable ownerId or createdAt on update',
    collection: 'userPhrases',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userA', ownerId: 'userB' },
  },
  {
    id: 11,
    name: 'Value poisoning usageCount with invalid type',
    collection: 'userPhrases',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userA', usageCount: '999999' },
  },
  {
    id: 12,
    name: 'Invalid entryType enum value',
    collection: 'userPhrases',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { callerUid: 'userA', entryType: 'SuperAdmin' },
  },
];
