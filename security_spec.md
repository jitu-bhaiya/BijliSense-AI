# BijliSense AI Firestore Security Specification

## 1. Data Invariants & Access Control Matrix

| Collection Path | Read (Get/List) | Create | Update | Delete | Key Invariants |
| --- | --- | --- | --- | --- | --- |
| `/users/{userId}` | Owner (`auth.uid == userId`) or Admin | Owner (`role == 'user'`) or Admin | Owner (cannot change `uid`, `role`, `createdAt`) or Admin | Admin only | `uid == userId`, `createdAt == request.time`, `updatedAt == request.time`, bounded string lengths, `hasOnly` whitelist |
| `/users/{userId}/energyNotes/{noteId}` | Owner or Admin | Owner (`uid == userId`) | Owner (`uid`, `createdAt` immutable) | Owner or Admin | `category` in allowed enum, `title <= 160`, `summary <= 2000`, `createdAt == request.time` |
| `/users/{userId}/gameScores/{scoreId}` | Owner or Admin | Owner (`uid == userId`) | Denied (immutable score log) | Owner or Admin | `score >= 0 && score <= 1000000`, `waveReached >= 1 && waveReached <= 100`, `unitsSavedKwh >= 0` |
| `/users/{userId}/mediaCreations/{creationId}` | Owner or Admin | Owner (`uid == userId`) | Denied (immutable audit log) | Owner or Admin | `mediaType` in `['image','video','music','transcript']`, `prompt <= 1000`, `model <= 80` |
| `/{document=**}` | Denied | Denied | Denied | Denied | Default-deny catch-all |

## 2. Adversarial Threat Scenarios (Dirty Dozen)
1. **Unauthenticated read/write**: Any request with `request.auth == null` must fail on all paths.
2. **Cross-tenant profile read**: User A reading `/users/userB` or `/users/userB/energyNotes/*` must fail.
3. **Self-escalation to admin on create**: User creating `/users/{uid}` with `role: "admin"` must fail unless already verified admin email.
4. **Role tampering on update**: User updating `/users/{uid}` with `role: "admin"` must fail.
5. **Unverified admin email spoofing**: Token with admin email but `email_verified: false` must NOT satisfy `isAdmin()`.
6. **Extra undeclared field injection**: Creating/updating documents with extra keys (`isPremium: true`) must fail via `hasOnly`.
7. **Timestamp forgery**: Creating a record with backdated `createdAt` (`!= request.time`) must fail.
8. **Immutable field mutation**: Updating `uid` or `createdAt` on `/users/{uid}` or `energyNotes` must fail.
9. **Score tampering**: Updating an existing `gameScores` document or submitting negative/overflow scores must fail.
10. **Oversized payload DoS**: Submitting `summary` > 2000 chars or `prompt` > 1000 chars must fail.
11. **Malformed document IDs**: Path IDs containing invalid characters or exceeding 128 chars must fail.
12. **Unbounded list dump**: Listing subcollections with `request.query.limit > 100` (or unlimited on user directory) must be guarded.
