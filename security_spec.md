# Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **User Profile PII Isolation (`/users/{userId}`)**: A user document can only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`. Listing `/users` is strictly forbidden.
2. **Ownership Integrity (`/savedProfiles/{profileId}`, `/documentAnalyses/{analysisId}`)**: Every document must set `ownerId == request.auth.uid` on creation, `ownerId` is immutable on update, and reads/lists/updates/deletes are strictly restricted to the verified owner (`resource.data.ownerId == request.auth.uid`).
3. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on updates. `updatedAt` must equal `request.time` on both create and update.
4. **Schema & Volumetric Bounds**: No shadow/ghost fields are allowed (`hasOnly`). Every string field has an explicit `.size()` ceiling; every array field has an explicit `.size() <= MAX` ceiling and element type checks; every single-document path variable (`userId`, `profileId`, `analysisId`) must pass `isValidId()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/savedProfiles/prof_1` or creating a profile with `auth == null`.
2. **Unverified Email Write**: Creating `/savedProfiles/prof_1` with `auth.token.email_verified == false`.
3. **PII Cross-User Read**: User B (`uid: "user_b"`) attempting `get` on `/users/user_a`.
4. **Users Collection Scraping**: Any authenticated user attempting `list` on `/users`.
5. **Identity Spoofing on Create**: User A creating `/savedProfiles/prof_2` with `ownerId: "user_b"`.
6. **Ownership Hijack on Update**: User A updating `/savedProfiles/prof_1` to change `ownerId` to `"user_b"`.
7. **Shadow/Ghost Field Injection on Create**: Creating `/savedProfiles/prof_3` with extra field `isAdmin: true`.
8. **Shadow Field Injection on Update**: Updating `/savedProfiles/prof_1` with `affectedKeys` including `isVerified: true`.
9. **Immutable `createdAt` Tampering**: Updating `/savedProfiles/prof_1` with a modified `createdAt`.
10. **Client-Forged Timestamp**: Creating `/documentAnalyses/doc_1` with a past `createdAt` instead of `serverTimestamp()`.
11. **ID Poisoning / Resource Exhaustion**: Writing to `/savedProfiles/` with an invalid or >128 char document ID (`"bad/id$!..."`) or a `customAbout` string exceeding 2800 chars.
12. **Unbounded Array Poisoning**: Writing `/documentAnalyses/doc_2` with `fileNames` containing 20 items (`> 12`) or `qaHistory` with 50 items (`> 30`), or querying `list` on `/savedProfiles` without scoping to `ownerId == request.auth.uid`.
