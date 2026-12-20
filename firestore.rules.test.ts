/**
 * Security Rules Verification Suite (Dirty Dozen Payloads) for Mein LernCampus.
 * Run against Firebase Local Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-family read denied',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'get',
    path: 'families/userA/children/child_1/materials/mat_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-family list denied',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'list',
    path: 'families/userA/children',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email create denied',
    actorUid: 'userA',
    emailVerified: false,
    operation: 'create',
    path: 'families/userA',
    payload: { ownerId: 'userA', ownerEmail: 'a@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/child_1',
    payload: { ownerId: 'userB', slot: 1, firstName: 'Mia', gradeLevel: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-child childId mismatch denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/child_1/materials/mat_1',
    payload: { ownerId: 'userA', childId: 'child_2', subjectId: 's1', topicId: 't1', title: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: 'families/userA',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphan subject under missing child denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/non_existent/subjects/subj_1',
    payload: { ownerId: 'userA', childId: 'non_existent', name: 'Mathe' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid document ID poisoning denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/child_1/topics/bad$id_123456',
    payload: { ownerId: 'userA', childId: 'child_1', subjectId: 's1', title: 'Unit 1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Forged client createdAt timestamp denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/child_1/materials/mat_2',
    payload: { ownerId: 'userA', childId: 'child_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId/createdAt mutation denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: 'families/userA/children/child_1/topics/topic_1',
    payload: { ownerId: 'userB', masteryPercent: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal completed exam tampering denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: 'families/userA/children/child_1/exams/exam_1',
    payload: { grade: 1, percentage: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized text / unbounded array denied',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: 'families/userA/children/child_1/materials/mat_big',
    payload: {
      ownerId: 'userA',
      childId: 'child_1',
      extractedText: 'x'.repeat(65000),
      unreadableSections: Array.from({ length: 40 }, () => 'unleserlich'),
    },
    expected: 'PERMISSION_DENIED',
  },
];
