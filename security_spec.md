# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every document in `users/{userId}`, `userPhrases/{phraseId}`, and `savedVocab/{vocabId}` belongs strictly to the authenticated, email-verified user (`request.auth.uid`). No user can read, list, create, update, or delete another user's records.
2. **No Shadow Fields**: Create operations must include only allowlisted keys (`keys().hasAll(...) && keys().hasOnly(...)`). Update operations must explicitly allowlist changed fields via `affectedKeys().hasOnly(...)`.
3. **Immutable Identity & Timestamps**: `ownerId` / `uid` and `createdAt` can never be mutated after creation. `createdAt` on create and `updatedAt` on update must equal `request.time`.
4. **Resource Boundary Hardening**: Every string field enforces `.size() <= maxLength` matching `firebase-blueprint.json`; every single-document path ID enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. **Query-Enforced List Access**: Every `allow list` verifies `resource.data.ownerId == request.auth.uid`.

## 2. The Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/userPhrases/abc`.
2. Unverified email write (`email_verified: false`) to `/userPhrases/abc`.
3. Cross-user read: User B reading User A's `/userPhrases/docA`.
4. Cross-user list query without `where('ownerId', '==', uid)` filter.
5. Identity spoofing on create: User A creating `/userPhrases/doc1` with `ownerId: 'userB'`.
6. Shadow field injection: Creating a `userPhrases` doc with extra ghost field `isAdmin: true`.
7. Resource poisoning: Document ID exceeding 128 chars or containing invalid symbols (`../bad$id`).
8. Oversized string payload: `text` field > 500 characters in `userPhrases`.
9. Client timestamp forgery: Creating a `userPhrases` doc with client-supplied `createdAt` instead of `request.time`.
10. Immutable field mutation: Updating `ownerId` or `createdAt` on an existing `userPhrases` doc.
11. Value poisoning on allowed update key: Updating `usageCount` to a string or negative number.
12. Invalid `entryType` enum: Creating `userPhrases` with `entryType: 'SuperAdmin'`.
