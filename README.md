# Custom Gift Order Tracker

A React + Firebase application for custom gift order intake and production tracking. The secure API can run locally as Express and in production as a Netlify Function, keeping the frontend and API on one free hosting site.

## Customer and administrator access

- Customers submit orders without creating an account.
- Each new order receives a private, high-entropy tracking code shown once after submission.
- Customers can use that code to view limited progress information only.
- Administrators sign in with Firebase Authentication and are separately allowlisted by Firebase UID on the backend.
- The browser never reads or writes Firestore directly in the secure version. The trusted API uses Firebase Admin SDK.

## Project structure

- frontend/: React + Vite customer and admin interfaces.
- backend/: local Express API, Firebase Admin SDK integration, Netlify Function and tests.
- netlify.toml: free Netlify frontend + serverless API build/routing configuration.
- firestore.rules: denies direct client access to Firestore.
- docs/SECURITY_IMPLEMENTATION.md: setup, migration and verification notes.

## Local development

Prerequisites: Node.js 20+ and a Firebase project with Firestore and Email/Password Authentication enabled.

1. Copy frontend/.env.example to frontend/.env and fill in the Firebase web configuration. Set VITE_API_URL to http://localhost:5000/api for local Express development.
2. Copy backend/.env.example to backend/.env. Configure a Firebase service-account JSON value, admin UID allowlist and allowed frontend origin. Keep backend secrets private.
3. In backend/, run npm ci, then npm start.
4. In frontend/, run npm ci, then npm run dev.

The backend uses FIREBASE_SERVICE_ACCOUNT_JSON for local service-account credentials or Application Default Credentials where configured. Never commit either credential form.

## Free Netlify deployment

The root netlify.toml builds the frontend and deploys backend/netlify/functions/api.js as the /api/* serverless API. In Netlify, set the six VITE_FIREBASE_* web configuration values for the build and set FIREBASE_SERVICE_ACCOUNT_JSON, ADMIN_UIDS and ALLOWED_ORIGINS for Functions runtime. Leave VITE_API_URL unset so the frontend calls the same-origin /api endpoint. See DeploymentGuide.md for the complete setup.

Netlify Free includes Functions within its published usage limits. Keep auto-recharge disabled to maintain a strict $0 hosting budget.

## Security notes

Read docs/SECURITY_IMPLEMENTATION.md before configuring Firebase or hosting. Do not apply Firestore rules until the secure frontend and API are deployed and verified. The Admin SDK bypasses Firestore client rules.

Existing legacy orders remain in the same collection and visible to allowlisted admins. They do not have private tracking tokens. Do not generate replacement tokens for existing orders without independently verifying the customer.

## Quality checks

Run backend unit tests from backend/:

```bash
npm ci
npm test
```

Run frontend checks from frontend/:

```bash
npm ci
npm run lint
npm run build
```

The Firebase Emulator integration suite verifies real Firebase Auth token validation, Firestore persistence and the checked-in Firestore rules. From the repository root, run:

```bash
npx firebase-tools emulators:exec --project demo-gift-order-tracker --only auth,firestore "cd backend && npm run test:integration"
```

The emulator suite uses only the local demo project and must not be pointed at production. GitHub Actions runs frontend checks, backend unit tests, dependency audit and emulator integration tests.

Passing tests do not prove production IAM, Firebase Console settings or hosting secrets are correct. Verify those before applying rules or switching the production site.
