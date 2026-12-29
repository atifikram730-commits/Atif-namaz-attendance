# Google Sign-In Migration Plan

## Scope and safety
This branch is based on `firebase-secure-foundation`. It does not modify `main`, deploy Firebase Rules, or change existing Firestore records. The migration must be reviewed and tested before merge or deployment.

## Existing implementation findings
- Teacher and parent authentication currently use Firebase Phone Auth and depend on `request.auth.token.phone_number`.
- Teacher profiles store `phoneNumber`; mosque ownership is enforced through `activeTeacherUid`.
- Parent-child access currently depends on phone numbers in each child's `guardianPhones` array.
- Teacher transfer nomination and acceptance currently use the nominated phone number.
- Firestore Rules reject users without a verified phone claim. Merely replacing the login button would therefore lock out legitimate users or leave parent/transfer flows inconsistent.
- The repository's rules test script points to `test/firestore.rules.test.js`; the top-level `firestore.rules.test.js` path does not exist.

## Target identity model
Use Firebase Google provider sign-in and the immutable Firebase Auth UID as the identity key. Require a verified Google email (`email_verified == true`) wherever an email identity is used. Never authorize access from a client-supplied email alone.

### Teacher
- `teacherProfiles/{uid}`: `mosqueId`, `email`, `createdAt`.
- A teacher may read only their own profile.
- Mosque access remains bound to `activeTeacherUid == request.auth.uid`.
- First mosque creation and profile creation must be atomic.
- Transfer nomination stores a normalized, verified target email only as a pending invitation; acceptance must prove the signed-in UID/email matches that invitation and atomically changes `activeTeacherUid` plus creates the new profile.
- The old teacher loses access immediately after the active UID changes.

### Parent / guardian
- Add a dedicated guardian-link collection, for example `guardianLinks/{uid}_{childId}`, containing only `mosqueId`, `childId`, `email`, `createdAt`, and an explicit link status.
- A parent must prove possession of the child's one-time QR/link challenge while signed in. The client must not be able to create an arbitrary link by supplying a child ID.
- Firestore Rules must check the authenticated UID's guardian link for every child, attendance, and parent-message read/write.
- A single UID/email can link multiple siblings; each child can have up to two active guardian links. Do not store or expose guardian email lists in child-readable documents.
- Parent reads remain limited to linked children; parent attendance writes remain denied; notices remain pending until teacher review.

## Required coordinated changes
1. Add Google provider setup and account chooser sign-in UI for teacher and parent; remove phone OTP UI and phone-only auth state handling.
2. Replace phone-based teacher profile and transfer fields with verified-email invitation fields while keeping UID-based authorization.
3. Implement one-time QR guardian linking with server-enforced validation, sibling linking, and a maximum of two guardians per child.
4. Rewrite Firestore Rules to enforce verified Google identity, teacher UID ownership, guardian-link checks, message validation, and existing mosque isolation.
5. Update and extend emulator tests for teacher isolation, parent sibling links, cross-mosque denial, transfer acceptance/revocation, parent read-only attendance, and pending-message review.
6. Test the full app flows before merging. Do not deploy Rules or merge until the user approves.

## Important migration constraint
Existing records may contain phone-based guardian arrays and phone-based pending teacher nominations. Do not delete or overwrite them during this migration. A deliberate, reviewed migration path is required before switching production authorization from phone claims to email/UID links.
