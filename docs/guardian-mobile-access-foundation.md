# Guardian mobile access foundation (no parent Gmail or SMS OTP)

## Accepted product decision
- Teacher sign-in uses Firebase Google Sign-In.
- Parent/guardian must not be required to have Gmail or receive SMS OTP.
- The teacher enters up to two guardian mobile numbers on each child's record.
- The mobile number is a contact/delivery field only; it is not proof of identity.
- Each child gets a separate, revocable invitation link/QR. Teacher can share it immediately or later through WhatsApp.
- A parent can install the PWA from the invitation page and open it later from the Atif Namaz Hajri home-screen icon.
- Parent can read only linked child's attendance and submit pending notices. Parent cannot edit attendance or approve notices.
- Existing child QR for attendance must remain separate from the parent invitation credential.

## Secure no-OTP claim flow
1. Active teacher asks a trusted backend function to create an invitation for one child and one selected guardian contact slot.
2. Backend generates a cryptographically random, high-entropy, single-use token. Store only a hash of the token with mosque ID, child ID, slot, creation time, expiry, and unused status in a private collection.
3. App builds a share URL with the opaque token in the URL fragment (not a query parameter) so it is not sent in ordinary HTTP referrer requests. WhatsApp sharing is a user-initiated share action; do not send messages automatically.
4. Parent opens the link. Firebase Anonymous Auth creates a persistent UID without Gmail or SMS. The page sends the token to a callable Cloud Function over HTTPS.
5. Function validates the token hash, expiry, unused status, child/mosque binding, and available guardian slot; then atomically consumes the invite and creates a UID-keyed guardian relationship. The token cannot be replayed.
6. Firestore Rules authorize parent reads/writes only through that UID-keyed relationship. Never trust a child ID, phone number, or static attendance QR supplied by the client.
7. Teacher can revoke a guardian relationship or issue a replacement invitation. Expired, consumed, revoked, or rotated tokens must fail closed.

## Important limitations and safeguards
- A teacher-entered phone number is not independently verified when SMS OTP is intentionally removed. It is used only to label the guardian and choose the WhatsApp recipient; possession of the one-time invite link is the access proof.
- Treat the invite URL as a secret until claimed. Do not expose token values in Firestore-readable child documents, logs, analytics, or QR payloads beyond the opaque invitation.
- If a parent forwards the unclaimed invitation, whoever claims it first could bind it. Make the teacher able to revoke/rotate immediately and show the intended guardian name/child details before claim without revealing other children.
- Keep at most two active guardian relationships per child. Enforce slot reservation and claims atomically in trusted backend code; add emulator tests for concurrent claims and third-guardian denial.
- Do not deploy this flow until Cloud Functions, Firestore Rules, App Check/rate limits where appropriate, and emulator tests are implemented and reviewed.
- Do not delete or rewrite existing phone-based guardian arrays, attendance, messages, teacher profiles, mosque documents, or localStorage data during migration.

## PWA and notifications
- Keep the existing PWA manifest, service worker, and Atif app icons; add install guidance for Android home screen after a guardian successfully claims access.
- WhatsApp share is separate from push notifications. Implement FCM Web Push only after Firebase Messaging service worker, VAPID public key, permission UX, and per-UID device-token storage are configured.
- Push messages must not include sensitive attendance details; send a generic notification and require opening the app to view authorized data.
- Notification delivery is best-effort and depends on browser permission, supported device/browser, and network.

## Required implementation and test order
1. Keep this work on a non-main migration branch; never change main or production Firestore Rules during development.
2. Replace teacher Phone Auth with Google Sign-In and update teacher profiles/transfer to verified Google UID/email.
3. Add backend invitation creation/claim/revoke functions and UID-keyed guardian relationship documents.
4. Rewrite Firestore Rules for teacher UID ownership and guardian UID scope; preserve mosque isolation and pending-notice review.
5. Add emulator tests: cross-mosque denial, unrelated-child denial, attendance write denial, notice pending/immutable, invite expiry/replay/revocation, two-guardian cap, concurrent claim, teacher transfer and old-teacher lockout.
6. Add WhatsApp share UI, parent PWA install guidance, then FCM web push.
7. Run all tests and review the diff before any deployment or merge. No production deployment without explicit user approval.
