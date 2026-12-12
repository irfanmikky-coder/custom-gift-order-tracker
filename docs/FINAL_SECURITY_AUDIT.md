# Final Security Audit — Customer Gift Order Tracker

## Scope

This audit covers the proposed security branch `security/firestore-access-control`. It does not certify the live production site or authorize a production cutover.

## Implemented controls

- Customer order creation is handled by the Express API; browser clients no longer write directly to Firestore.
- New customer tracking codes are generated with cryptographically secure randomness. Only SHA-256 hashes are persisted.
- Public tracking responses expose order progress fields only and omit customer contact information and private notes.
- Administrator endpoints require a Firebase ID token and a server-side `ADMIN_UIDS` allowlist check.
- ID-token verification checks revocation; the backend service account should have Firestore data access (Cloud Datastore User) and Firebase Authentication Viewer for the read-only user lookup used by revocation checking. It must not receive Firebase Authentication Admin.
- Firestore client rules deny all direct client reads and writes.
- Input validation, response headers, origin allowlisting, request-size limits, rate limits, and transactional status-history updates are implemented.
- CI uses lockfile-based installs, frontend lint/build, backend unit tests, Firebase Emulator integration tests, and an npm audit threshold. CI does not auto-fix dependencies or commit changes.

## Important compatibility and operational notes

- The currently published Netlify frontend is the legacy direct-Firestore app. Applying the restrictive rules before the replacement frontend/backend cutover would break its database access.
- Legacy orders remain visible to administrators through the backend, but they do not contain tracking-code hashes. Customers cannot use the new tracking flow for those old records. Do not issue replacement codes without independently verifying each customer.
- The in-memory rate limiter is per process. Use a shared rate-limit store before scaling to multiple backend instances.
- Production CORS must contain the exact deployed frontend origin.
- Backend credentials and the admin UID allowlist must be stored only as private backend environment variables. Never commit service-account JSON or private keys.
- The Firebase web API key is public client configuration; restrict it to the intended APIs and web origins where practical. It is not a substitute for server-side authorization.

## External setup state last confirmed by the project owner

- Firebase Email/Password sign-in is enabled.
- The backend service account has Cloud Datastore User and Firebase Authentication Viewer roles.
- No service-account key was generated or shared in chat.
- No Render backend service had been created.
- The existing Netlify site had no environment variables configured.
- Production Firestore rules were not changed as part of this work.

Reconfirm all hosting and IAM state immediately before any cutover; dashboard state may have changed since it was last checked.

## Cutover gate — not yet complete

Before production release, an authorized operator must:

1. Create/configure the backend service on Render from the reviewed branch.
2. Add the service-account JSON, exact administrator UID allowlist, and exact frontend origin as private backend variables.
3. Configure the Netlify replacement build with the Firebase public web config and the backend API URL.
4. Verify backend health, admin sign-in, non-admin denial, customer order creation, one-time tracking-code display, tracking privacy, admin listing/status updates, and CORS using the deployed services.
5. Verify anonymous Firestore client access is denied using the intended Firebase project.
6. Only after those checks, obtain explicit project-owner approval before merging, deploying the replacement frontend, or applying restrictive production Firestore rules.

## Approval boundary

This branch is prepared for review and deployment preparation only. No production merge, deployment, live Firestore rules change, or customer-data migration is authorized by this document.
