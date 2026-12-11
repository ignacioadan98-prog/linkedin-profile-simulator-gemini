/**
 * Phase 0 Security Verification Matrix for Firestore Rules (`firestore.rules`).
 * Documents and verifies all 12 "Dirty Dozen" attack payloads against the deployed ruleset invariants.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: 'users' | 'savedProfiles' | 'documentAnalyses';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  auth: { uid: string; email_verified: boolean } | null;
  pathId?: string;
  payload?: Record<string, unknown>;
  enforcedBy: string;
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated create on savedProfiles',
    collection: 'savedProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: null,
    pathId: 'prof_1',
    payload: { ownerId: 'anon', title: 'Test' },
    enforcedBy: 'isVerifiedUser()'
  },
  {
    id: 'DD-02',
    name: 'Unverified email create on savedProfiles',
    collection: 'savedProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: false },
    pathId: 'prof_1',
    payload: { ownerId: 'user_a', title: 'Test' },
    enforcedBy: 'request.auth.token.email_verified == true'
  },
  {
    id: 'DD-03',
    name: 'Cross-user PII get on /users/{userId}',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_b', email_verified: true },
    pathId: 'user_a',
    enforcedBy: 'isOwner(userId)'
  },
  {
    id: 'DD-04',
    name: 'List scraping on /users',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    enforcedBy: 'allow list: if false'
  },
  {
    id: 'DD-05',
    name: 'Identity spoofing ownerId on create',
    collection: 'savedProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'prof_2',
    payload: { ownerId: 'user_b', title: 'Spoofed' },
    enforcedBy: 'data.ownerId == request.auth.uid'
  },
  {
    id: 'DD-06',
    name: 'Ownership hijack on update',
    collection: 'savedProfiles',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'prof_1',
    payload: { ownerId: 'user_b' },
    enforcedBy: 'incoming().ownerId == existing().ownerId && affectedKeys().hasOnly(...)'
  },
  {
    id: 'DD-07',
    name: 'Shadow field injection on create',
    collection: 'savedProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'prof_3',
    payload: { ownerId: 'user_a', isAdmin: true },
    enforcedBy: 'data.keys().hasOnly([...])'
  },
  {
    id: 'DD-08',
    name: 'Shadow field injection on update',
    collection: 'savedProfiles',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'prof_1',
    payload: { isVerified: true },
    enforcedBy: 'incoming().diff(existing()).affectedKeys().hasOnly([...])'
  },
  {
    id: 'DD-09',
    name: 'Immutable createdAt tampering on update',
    collection: 'savedProfiles',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'prof_1',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    enforcedBy: 'incoming().createdAt == existing().createdAt'
  },
  {
    id: 'DD-10',
    name: 'Client-forged timestamp on create',
    collection: 'documentAnalyses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'doc_1',
    payload: { ownerId: 'user_a', createdAt: '2021-01-01T00:00:00Z' },
    enforcedBy: 'incoming().createdAt == request.time'
  },
  {
    id: 'DD-11',
    name: 'ID poisoning & string size overflow',
    collection: 'savedProfiles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    pathId: 'invalid$id!with/symbols',
    payload: { customAbout: 'x'.repeat(3500) },
    enforcedBy: 'isValidId(profileId) && data.customAbout.size() <= 2800'
  },
  {
    id: 'DD-12',
    name: 'Unbounded array & unscoped list query',
    collection: 'documentAnalyses',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_a', email_verified: true },
    payload: { fileNames: Array.from({ length: 20 }, (_, i) => `f${i}.pdf`) },
    enforcedBy: 'data.fileNames.size() <= 12 && resource.data.ownerId == request.auth.uid'
  }
];
