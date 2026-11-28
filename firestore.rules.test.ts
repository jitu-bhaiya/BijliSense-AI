/**
 * Firestore Security Rules Verification Matrix (Unit Test Specification)
 * Validates the Dirty Dozen security invariants defined in security_spec.md.
 */

export interface RuleTestCase {
  name: string;
  actor: 'anonymous' | 'owner' | 'otherUser' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'allow' | 'deny';
}

export const FIRESTORE_RULE_TEST_MATRIX: RuleTestCase[] = [
  { name: 'Deny anonymous profile read', actor: 'anonymous', operation: 'get', path: '/users/u1', expected: 'deny' },
  { name: 'Allow owner profile get', actor: 'owner', operation: 'get', path: '/users/u1', expected: 'allow' },
  { name: 'Deny cross-tenant profile read', actor: 'otherUser', operation: 'get', path: '/users/u1', expected: 'deny' },
  { name: 'Deny self-escalation to admin on create', actor: 'owner', operation: 'create', path: '/users/u1', expected: 'deny' },
  { name: 'Allow owner create user profile with serverTimestamp', actor: 'owner', operation: 'create', path: '/users/u1', expected: 'allow' },
  { name: 'Deny non-admin listing all users', actor: 'owner', operation: 'list', path: '/users', expected: 'deny' },
  { name: 'Allow admin listing users with limit <= 100', actor: 'admin', operation: 'list', path: '/users', expected: 'allow' },
  { name: 'Allow owner creating energy note', actor: 'owner', operation: 'create', path: '/users/u1/energyNotes/n1', expected: 'allow' },
  { name: 'Deny cross-tenant energy note read', actor: 'otherUser', operation: 'get', path: '/users/u1/energyNotes/n1', expected: 'deny' },
  { name: 'Deny mutating game high scores', actor: 'owner', operation: 'update', path: '/users/u1/gameScores/s1', expected: 'deny' },
  { name: 'Allow owner creating game high score', actor: 'owner', operation: 'create', path: '/users/u1/gameScores/s1', expected: 'allow' },
  { name: 'Deny unknown collection catch-all', actor: 'admin', operation: 'get', path: '/unknown/doc1', expected: 'deny' },
];
