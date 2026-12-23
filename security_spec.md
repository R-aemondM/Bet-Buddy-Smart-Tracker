# Security Specification — SmartBetTracker (Online Versus Mode + Admin Score Entry)

## 1. Data Invariants
1. **Private Solo Isolation:** A Solo user profile (`/users/{uid}`) and all Solo bet slips (`/users/{uid}/slips/{slipId}`) belong strictly to `uid`. No other user (including room members or other signed-in users) can read, list, create, modify, or delete them.
2. **PII Isolation:** User email addresses are never written into `/rooms`, `/rooms/{roomId}/members`, `/rooms/{roomId}/bets`, or `/matchResults`. Only Firebase Auth verified email claims (`request.auth.token.email_verified == true`) are inspected for bootstrapped admin identity.
3. **Room Membership Master Gate:** Access to `/rooms/{roomId}/members` and `/rooms/{roomId}/bets` requires verified authentication AND current membership in `/rooms/{roomId}/members/{request.auth.uid}` (or being the room owner or an admin).
4. **No Blanket Listing:** `/rooms` cannot be listed globally. Users discover their joined rooms through their own private `/users/{uid}/roomLinks` index or fetch a room document directly by exact invite code.
5. **Atomic Room Creation & Join:** Joining a room writes both `/rooms/{roomId}/members/{uid}` and `/users/{uid}/roomLinks/{roomId}` in a single atomic batch (`existsAfter`).
6. **Terminal State Locking:** Once a Versus duel reaches a settled status (`PLAYER_A_WON`, `PLAYER_B_WON`, `PUSH`, or `VOID`), regular room members cannot alter it. Only the room owner or an admin can override a settled duel.
7. **Admin-Only Official Results:** Only verified admins (`alyssarm2508@gmail.com` with `email_verified == true`, or users with an `/admins/{uid}` document) can create, update, or delete `/matchResults/{matchId}`. Any verified user can read published results (`published == true`).
8. **Strict Validation & Temporal Integrity:** Every `create` and `update` runs a standalone `isValid[Entity]()` helper enforcing allowed/required keys, string `.size()` bounds, numeric bounds, ID regexes, immutable owner/creator fields, and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User Solo Slip Read:** User B attempts `get /users/userA/slips/slip1`. -> Must return `PERMISSION_DENIED`.
2. **Owner ID Spoofing on Slip Create:** User B attempts `create /users/userB/slips/slip1` with `ownerId: "userA"`. -> Must return `PERMISSION_DENIED`.
3. **Ghost/Shadow Field Injection:** User A attempts `create /users/userA/slips/slip1` with an extra `isVerified: true` field. -> Must return `PERMISSION_DENIED`.
4. **ID Poisoning:** User A attempts `create /users/userA/slips/<1500 char junk string>`. -> Must return `PERMISSION_DENIED`.
5. **Unauthenticated Room Access:** Signed-out client attempts `get /rooms/FIRE24/bets/bet1`. -> Must return `PERMISSION_DENIED`.
6. **Global Room Scraping:** Signed-in User B attempts `list /rooms`. -> Must return `PERMISSION_DENIED`.
7. **Non-Member Duel Read:** Signed-in User C (not in room `FIRE24`) attempts `get /rooms/FIRE24/bets/bet1`. -> Must return `PERMISSION_DENIED`.
8. **Non-Member Duel Create:** Signed-in User C attempts `create /rooms/FIRE24/bets/bet2` with `roomId: "FIRE24"`. -> Must return `PERMISSION_DENIED`.
9. **Terminal State Tampering:** Regular member attempts `update /rooms/FIRE24/bets/settledBet` changing `status` back to `PENDING` or swapping `sideA.stake`. -> Must return `PERMISSION_DENIED`.
10. **Non-Admin Match Result Forge:** Regular member attempts `create /matchResults/res1` with `homeGoals: 5`. -> Must return `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoof:** Attacker with `email: "alyssarm2508@gmail.com"` and `email_verified: false` attempts `create /matchResults/res1`. -> Must return `PERMISSION_DENIED`.
12. **Client Timestamp Forgery:** User A attempts `create /matchResults/res1` or `create /rooms/FIRE24/bets/bet1` with a past client-supplied `createdAt` instead of `request.time`. -> Must return `PERMISSION_DENIED`.
