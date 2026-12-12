# Final Security Audit — Customer Gift Order Tracker

## Scope

This audit covers the proposed security branch security/firestore-access-control and its free Netlify Functions deployment path. It does not certify the live production site until hosting secrets, Firebase IAM, and end-to-end production checks are completed.

## Implemented controls

- Customer order creation and tracking run through a trusted API. The production Netlify path is implemented as a serverless function; the Express server remains available for local development and standalone hosting.
- New tracking codes use cryptographically secure randomness. Only SHA-256 hashes are stored.
- Public tracking responses expose progress fields only and omit customer contact details and private notes.
- Administrator endpoints require a Firebase ID token, revocation checking, and a server-side ADMIN_UIDS allowlist.
- Firestore browser rules deny direct client reads and writes. Firebase Admin SDK server access bypasses those client rules.
- Input validation, response security headers, origin allowlisting, request-size limits in the Express runtime, rate limits, and transactional status-history updates are implemented.
- CI includes frontend lint/build, backend unit tests, dependency audit, and Firebase Auth/Firestore Emulator integration tests.
- The Netlify function has its own tests for health, origin rejection, order validation, tracking privacy, and admin UID authorization.

## Compatibility and operational notes

- The currently published production Netlify frontend is the legacy direct-Firestore application. Do not apply the restrictive rules until the replacement frontend and API are live and verified together.
- Legacy orders remain visible to allowlisted administrators, but they do not contain tracking-code hashes. Customers cannot use the new tracking flow for old records. Do not issue replacement codes without independently verifying customers.
- The built-in rate limiter is in-memory and per function instance; it is not a global shared counter.
- The production function requires private runtime environment variables FIREBASE_SERVICE_ACCOUNT_JSON, ADMIN_UIDS, and ALLOWED_ORIGINS. Never put these in Git or frontend VITE_* variables.
- The public Firebase web configuration for the existing project is included as a frontend default and may be overridden by VITE_FIREBASE_* variables.
- The admin orders endpoint currently returns at most 500 latest records. If the database grows beyond that, implement cursor pagination before treating the admin list as complete.

## External setup status last checked

- Firebase Email/Password sign-in is enabled.
- The backend service account has Cloud Datastore User and Firebase Authentication Viewer roles.
- No service-account JSON key was generated or shared in chat.
- The existing Netlify site has a production URL, but private function runtime variables still need to be configured.
- Render Blueprint creation was blocked by a payment-information requirement. The free Netlify Functions route was added as the alternative.
- Production Firestore rules and customer records have not been changed by this security branch work.

## Cutover checklist

1. Add FIREBASE_SERVICE_ACCOUNT_JSON, ADMIN_UIDS, and ALLOWED_ORIGINS to the Netlify site's Functions runtime environment. Keep the service-account JSON private.
2. Confirm the Deploy Preview build succeeds and /api/health returns status ok.
3. Verify customer order creation, one-time tracking-code display, tracking privacy, admin login, non-admin denial, admin list/detail/status updates, and origin rejection.
4. Confirm the replacement production frontend is active before applying restrictive Firestore rules.
5. Apply the checked-in firestore.rules only to the intended Firebase project after the replacement is verified.
6. Re-test the production site and confirm existing orders remain available.

## Data handling

No database reset is required. Existing customer orders should remain in the current Firestore orders collection. Do not delete production records as a deployment shortcut.

## Release status

Code and CI checks are prepared on the security branch. The latest confirmed full CI run passed on commit 614b8afbd5805f7040251ecea0e0799082e4378e; later changes after that run are limited to the Netlify Node runtime pin, Firebase public-config fallback, and documentation and should be included in the next CI run.

The Netlify Deploy Preview for commit d849ddd1829f296a12ce16b43bdc2af4bd42e252 is marked ready, and CI is green. The live production site is not yet certified. The remaining blocker is the private Netlify Functions environment configuration and end-to-end verification of the authenticated/admin/customer flows.
