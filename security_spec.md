# Security Specification – Mein LernCampus

## 1. Data Invariants
1. **Strict Family Ownership**: Every document under `/families/{familyId}/**` belongs exclusively to `familyId == request.auth.uid`, and `request.auth.token.email_verified == true` is required for all read/write access.
2. **Strict Child Isolation**: Every subcollection under `/families/{familyId}/children/{childId}/**` (`subjects`, `topics`, `materials`, `flashcards`, `attempts`, `exams`, `coachSessions`) must store `ownerId == request.auth.uid` and `childId == childId` matching the parent path wildcard, and the parent child document must exist on creation.
3. **Immutable Outcomes & Audit Trails**: Completed practice exams (`exams`) and learning attempts (`attempts`) are immutable once created (`allow update: if false`).
4. **Temporal & Schema Integrity**: `createdAt` must equal `request.time` on creation and never change on update; `updatedAt` must equal `request.time` on create/update; shadow/unknown keys are rejected via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.
5. **Bounded Payloads**: Every string and array enforces explicit maximum lengths to prevent resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Family Read**: User B attempts `get` on `/families/userA/children/child1/materials/mat1` -> `PERMISSION_DENIED`.
2. **Cross-Family List Scraping**: User B attempts `list` on `/families/userA/children` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/families/uid` -> `PERMISSION_DENIED`.
4. **Identity Spoofing**: User A creates a child profile with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Cross-Child Injection**: User A creates a material under `children/child1/materials/m1` with `childId: "child2"` -> `PERMISSION_DENIED`.
6. **Shadow Ghost Field**: User A updates `/families/userA` adding `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphan Child Subcollection**: User A creates a subject under non-existent `children/ghostChild/subjects/s1` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User A creates a topic with a 200-char ID containing invalid characters (`../bad$id`) -> `PERMISSION_DENIED`.
9. **Client Timestamp Tampering**: User A creates a material with a forged past `createdAt` timestamp -> `PERMISSION_DENIED`.
10. **Immutable Field Overwrite**: User A updates a topic attempting to change `ownerId`, `childId`, or `createdAt` -> `PERMISSION_DENIED`.
11. **Terminal State Tampering**: User A attempts to update an already completed practice exam (`exams/{examId}`) to change `grade: 1` -> `PERMISSION_DENIED`.
12. **Array / String Overflow**: User A creates a material with `extractedText` > 60,000 chars or `unreadableSections` > 30 items -> `PERMISSION_DENIED`.
