# Security Specification — University Attendance Cloud Self-Storage

## 1. Data Invariants
1. Every self-storage workspace under `/users/{userId}/workspaces/{workspaceId}` MUST have `ownerId == userId == request.auth.uid`, and `ownerId` is immutable after creation.
2. Private user PII (`/users/{userId}/private/{docId}`) is readable and writable strictly by the verified owner (`isOwner(userId)`) or a verified admin (`isAdmin()`).
3. Users CANNOT self-assign `role: "admin"` in `/users/{userId}/private/{docId}` unless they already pass `isAdmin()`.
4. Admin registry `/admins/{adminUid}` can only be read, created, updated, or deleted by verified admins (`isAdmin()`).
5. All IDs (`userId`, `workspaceId`, `adminUid`, `docId`, `emailHash`) MUST pass `isValidId()` (`^[a-zA-Z0-9_-]+$`, max 128 chars).
6. All `updatedAt` / `createdAt` timestamps MUST equal `request.time`.
7. `/allowed_doctors/{emailHash}` can only be created, listed, updated, or deleted by verified admins (`isAdmin()`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read/write to `/users/u1/workspaces/main` -> PERMISSION_DENIED.
2. Cross-user read to `/users/u2/workspaces/main` by `u1` -> PERMISSION_DENIED.
3. Cross-user write with spoofed `ownerId: "u1"` inside `/users/u2/workspaces/main` -> PERMISSION_DENIED.
4. Self-privilege escalation: `u1` writes `role: "admin"` to `/users/u1/private/profile` -> PERMISSION_DENIED.
5. Non-admin `u1` attempts to add themselves to `/admins/u1` -> PERMISSION_DENIED.
6. Shadow/ghost field injection: adding `isSuperUser: true` to `/users/u1/workspaces/main` -> PERMISSION_DENIED (`hasOnly`).
7. Unverified email spoof: admin email with `email_verified: false` -> PERMISSION_DENIED.
8. Oversized ID poisoning (`workspaceId` > 128 chars or containing `$` / `/`) -> PERMISSION_DENIED.
9. Client timestamp tampering (`updatedAt: "2020-01-01"` instead of `request.time`) -> PERMISSION_DENIED.
10. PII leak via `list` query on `/users/u2/private` by `u1` -> PERMISSION_DENIED.
11. Mutating `ownerId` on workspace update -> PERMISSION_DENIED.
12. Unbounded array poisoning (`students` > 1000 items or non-list type) -> PERMISSION_DENIED.
