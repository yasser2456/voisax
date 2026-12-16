# Voisax Firestore Security Specification

## 1. Data Invariants
1. **User Isolation & PII Protection**: Documents in `users/{userId}` contain PII (`email`, `displayName`, `photoURL`) and can only be read, created, or updated by the authenticated owner (`request.auth.uid == userId`) with verified email (`request.auth.token.email_verified == true`).
2. **Generation Ownership**: Every document in `generations/{generationId}` must belong to `request.auth.uid` (`uid == request.auth.uid`), cannot change ownership or `createdAt` on update, and list queries must filter by `resource.data.uid == request.auth.uid`.
3. **Draft Ownership**: Documents in `drafts/{userId}` can only be read or written by the matching authenticated user (`request.auth.uid == userId`) with bounded payload sizes.
4. **Immutable Fields & Temporal Integrity**: `createdAt`, `uid`, and `id` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.

## 2. Dirty Dozen Attack Payloads
1. Unauthenticated read of `/users/victim123` -> `PERMISSION_DENIED`
2. Authenticated non-owner read of `/users/victim123` -> `PERMISSION_DENIED`
3. Unverified email user creating `/users/userA` -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true`) on `/users/userA` create -> `PERMISSION_DENIED`
5. Self-upgrading `plan` to `'pro'` via update without allowed action or invalid type -> wait: user can only update allowed profile/settings/usage/plan-stub or we strictly allowlist allowed keys and types!
6. Spoofing `uid` in `/generations/gen1` (`uid: "victim123"`) -> `PERMISSION_DENIED`
7. Oversized `id` (`"a".repeat(200)`) in `/generations/{id}` -> `PERMISSION_DENIED`
8. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
9. List query on `/generations` without owner filter (evaluated against another user's `resource.data.uid`) -> `PERMISSION_DENIED`
10. Updating `uid` or `createdAt` on `/generations/gen1` -> `PERMISSION_DENIED`
11. Injecting 1MB string into `/drafts/userA.studioText` (> 10000 chars) -> `PERMISSION_DENIED`
12. Deleting another user's `/generations/gen_victim` -> `PERMISSION_DENIED`
