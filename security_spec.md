# TrailRail Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths under `/databases/{database}/documents` are denied for both reads and writes.
2. **PII Isolation (Split Collection)**: `/users/{userId}` stores only public-safe profile fields (zero email). Private email and canonical hidden location (`city`, `state`, `country`) live exclusively in `/users/{userId}/private/info`, readable and writable only by `request.auth.uid == userId`.
3. **Profile Privacy**: Non-owners may `get` `/users/{userId}` only when `resource.data.showProfilePublicly == true`. Listing `/users` is strictly restricted to `resource.data.ownerId == request.auth.uid`.
4. **Master Gate Ownership**: Bucket list entries (`/users/{userId}/bucketList/{itemId}`) and per-trek gear checklists (`/users/{userId}/checklists/{checklistId}`) require the authenticated verified user to match `{userId}`, match `ownerId`, and have an existing parent `/users/{userId}` document.
5. **Bounded Arrays**: Every trek checklist `items` list is strictly bounded to `<= 150` map entries, with first-element structural validation when non-empty.
6. **Public Community Posts**: `/posts/{postId}` documents must declare `visibility == 'public'`, link to an existing `/users/{request.auth.uid}` profile on create, initialize `likesCount == 0` and `commentsCount == 0`, and preserve immutable `authorId` and `createdAt`.
7. **Atomic Likes & Comments**: `/posts/{postId}/likes/{likeUserId}` requires `likeUserId == request.auth.uid` and verifies via `getAfter`/`existsAfter` that `posts/{postId}.likesCount` changes by exactly `+1` on create and `-1` on delete. `/posts/{postId}/comments/{commentId}` verifies `commentsCount` changes atomically by `+1` on create and `-1` on delete. Only the comment author or the parent post author may delete a comment.
8. **Temporal Integrity & Path Hardening**: Every single-document operation validates document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars). `createdAt` must equal `request.time` on creation and never change; `updatedAt` must equal `request.time` on create and update.
9. **Verified Users**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/posts/post-1` with `request.auth == null`.
2. **Unverified Email Write**: Creating `/users/uidA` where `request.auth.token.email_verified == false`.
3. **Identity Spoofing on Post Create**: User A creating `/posts/post-2` with `authorId: "uidB"`.
4. **Cross-User PII Read**: User B calling `get` on `/users/uidA/private/info`.
5. **Private Profile Leak**: User B calling `get` on `/users/uidA` where `showProfilePublicly == false`.
6. **Blanket User List Scraping**: User B calling `list` on `/users` without `where('ownerId', '==', 'uidB')`.
7. **Shadow / Ghost Field Injection**: User A updating `/users/uidA` with an undeclared key `isAdmin: true` or `isVerified: true`.
8. **Cross-User Bucket List Write**: User B creating `/users/uidA/bucketList/bkt-1`.
9. **Oversized Checklist Array (DoW)**: User A writing a checklist with `items.length == 151`.
10. **Path ID Poisoning**: Creating `/posts/bad$id..with.dots` or an ID exceeding 128 characters.
11. **Non-Atomic Like Manipulation**: User B updating `/posts/post-1.likesCount` from `0` to `99` or without creating `/posts/post-1/likes/uidB` in the same batch.
12. **Client-Forged Timestamp / Immutable Tampering**: User A updating `/posts/post-1` while modifying `createdAt` or `authorId`, or submitting a client-chosen `updatedAt != request.time`.
