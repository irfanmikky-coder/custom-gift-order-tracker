# Customer Gift Order Tracker — Security Implementation

## Access model

- Customers submit orders without creating accounts.
- A customer receives a one-time display of a 256-bit random tracking token.
- Only the SHA-256 hash of that token is stored in Firestore.
- Public tracking returns order reference, product, status, delivery estimate and status timestamps only. It never returns customer name, phone, email or private notes.
- Administrators authenticate with Firebase Authentication. The backend verifies the Firebase ID token and checks the UID against the server-only ADMIN_UIDS allowlist.

## Backend configuration

Install backend dependencies with `npm install`; the server loads local values from `backend/.env` through dotenv. Set these environment variables on the backend host:

- FIREBASE_SERVICE_ACCOUNT_JSON: complete Firebase service-account JSON, stored as a private secret. Grant the service account only the Firestore data access it needs (Cloud Datastore User / `roles/datastore.user`, or your organization's approved equivalent). Because this backend calls `verifyIdToken(token, true)` to check token revocation, also grant Firebase Authentication Viewer (`roles/firebaseauth.viewer`) for the required read-only user lookup. Do not grant Firebase Authentication Admin to this backend service account.
- ADMIN_UIDS: comma-separated Firebase Authentication UIDs permitted to administer orders.
- ALLOWED_ORIGINS: exact frontend origins, comma-separated.
- TRUST_PROXY=1 when hosted behind a trusted proxy.
- PORT: supplied by the hosting platform or 5000 locally.

Never put service-account credentials, ADMIN_UIDS or private keys in frontend variables or Git.

## Frontend configuration

Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_APP_ID. Set VITE_API_URL to the backend API base URL, ending in /api. The Firebase web API key is public app configuration; authorization is enforced by the backend and Firestore rules.

## Firebase Console steps still required

1. Enable Email/Password under Firebase Authentication.
2. Create the administrator user in Authentication > Users.
3. Copy that user's UID into backend ADMIN_UIDS.
4. Create a service account for the backend and store its JSON only in the backend host's secret environment variables.
5. Review and apply root firestore.rules in Firebase Console only after confirming the backend service account is configured.
6. Add the exact frontend URL to ALLOWED_ORIGINS.

Do not apply rules before the backend is configured and tested. Admin SDK bypasses Firestore client rules; never expose its credentials.

## Legacy orders

Existing orders remain in the same orders collection and can be viewed by an allowlisted administrator through the backend. Legacy orders do not have trackingCodeHash, so existing customers cannot use the new private tracking flow for those records. Do not issue tracking codes for old records without verifying customer identity through a separate trusted process.

## Operational limitations

The built-in rate limiter is process-local. For multiple backend instances, replace it with a shared store such as Redis. Keep request logs free of tracking tokens and personal data.

## Verification checklist

- Customer can create an order and receives one private token.
- Firestore stores only the token hash.
- Tracking endpoint returns no customer PII or private notes.
- Invalid and unknown tokens return the same not-found response.
- Anonymous clients cannot read or write Firestore directly.
- Non-admin Firebase users receive 403 from admin endpoints.
- Missing or invalid ID tokens receive 401.
- Allowlisted admins can list orders and update only approved statuses.
- Status changes are written transactionally with history.
- Rate limits return 429.

The backend test suite is split into unit tests and Firebase Emulator integration tests. `npm run test:unit` runs eight Node.js HTTP-level tests against an injected in-memory Firestore/auth test double. `npm run test:integration` runs against the Firebase Authentication and Firestore emulators configured in the root `firebase.json`; it verifies real emulator ID-token validation, the admin UID allowlist, order persistence, tracking privacy, transactional status updates, and denial of unauthenticated direct Firestore reads by the checked-in rules. CI runs both suites. Emulator success does not prove production IAM or live Firebase project configuration; those still require a separate review before applying rules or deploying.
