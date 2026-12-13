# Mandi Mitra Firestore Security Specification

## 1. Core Data Invariants
1. **No Self-Assigned Admin**: Users registering in `/users/{userId}` may only select `role` in `['farmer', 'transport', 'buyer']` and `isVerified == false`. Only an existing admin (via `/admins/{uid}` or bootstrapped verified emails `srakshitha912@gmail.com` / `rakshithasemala@gmail.com`) may grant `role == 'admin'` or `isVerified == true`.
2. **PII Isolation**: Phone numbers, emails, and vehicle registration numbers live exclusively in `/users/{userId}/private/{docId}` and are readable only by `request.auth.uid == userId` or `isAdmin()`.
3. **Capacity Integrity**: On `/transportTrips/{tripId}`, `occupiedCapacityKg + availableCapacityKg == totalCapacityKg`, `availableCapacityKg >= 0`, and `occupiedCapacityKg >= 0`. Overbooking is rejected at the rule layer.
4. **Master Gate & Immutability**: Subcollection `/transportTrips/{tripId}/requests/{requestId}` requires the parent trip to exist and verifies `requesterId == request.auth.uid` on create. Only the requester can withdraw (`pending -> withdrawn`), and only the trip organizer (or admin) can accept or reject.
5. **Terminal State Locking**: Once a `transportTrips` doc reaches `completed` or `cancelled`, non-admins cannot mutate it. Once a `requests` doc reaches `rejected`, `withdrawn`, or `cancelled`, non-admins cannot reopen it.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.
7. **Crop Doctor Privacy**: `/cropScans/{scanId}` stores compact structured summaries only (never raw base64 photos), strictly owner-scoped for `get`, `list`, `create`, and `delete` with `update` disabled.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: `POST /users/{uid}` with `{ role: 'admin', isVerified: true }` -> DENIED.
2. **Profile Impersonation**: `POST /users/other_uid` by `attacker_uid` -> DENIED.
3. **PII Snooping**: `GET /users/farmerA/private/contact` by `farmerB` -> DENIED.
4. **Verified Badge Spoof on Trip**: `POST /transportTrips/t1` with `organizerVerified: true` when user's `/users/{uid}.isVerified == false` -> DENIED.
5. **Overbooking Injection**: `PATCH /transportTrips/t1` setting `occupiedCapacityKg: 2500, availableCapacityKg: -500` when `totalCapacityKg: 2000` -> DENIED.
6. **Unauthorized Trip Approval**: `PATCH /transportTrips/t1/requests/r1` setting `status: 'accepted'` by `requesterId` (instead of `organizerId`) -> DENIED.
7. **Shadow Field Injection**: `PATCH /users/{uid}` adding `{ isVerified: true, shadowFlag: 'x' }` -> DENIED.
8. **ID Poisoning**: `PUT /transportTrips/abc$invalid_1500_char_id...` -> DENIED.
9. **Terminal State Reopening**: `PATCH /transportTrips/t1` changing `status: 'cancelled'` back to `'open'` by non-admin -> DENIED.
10. **Blanket List Query on Private Reports**: `LIST /reports` by regular farmer without `reporterId == auth.uid` -> DENIED.
11. **Timestamp Forgery**: `POST /transportTrips/t1` with client-backdated `createdAt` -> DENIED.
12. **Fake Notification Injection**: `PATCH /notifications/n1` owned by `userA` modified by `userB` -> DENIED.
