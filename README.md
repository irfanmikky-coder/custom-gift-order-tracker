# Custom Gift Order Tracker

A React + Express + Firebase application for custom gift order intake and production tracking.

## Customer and administrator access

- Customers submit orders without creating an account.
- Each new order receives a private, high-entropy tracking code shown once after submission.
- Customers can use that code to view limited progress information only.
- Administrators sign in with Firebase Authentication and are separately allowlisted by Firebase UID on the backend.
- The browser never reads or writes Firestore directly. The backend uses Firebase Admin SDK.

## Project structure

- `frontend/`: React + Vite customer and admin interfaces.
- `backend/`: Express API, Firebase Admin SDK integration and authorization.
- `firestore.rules`: denies direct client access to Firestore.
- `docs/SECURITY_IMPLEMENTATION.md`: setup, migration and verification notes.

## Local development

Prerequisites: Node.js 20+ and a Firebase project with Firestore and Email/Password Authentication enabled.

1. Copy `frontend/.env.example` to `frontend/.env` and fill in the Firebase web configuration and API URL.
2. Copy `backend/.env.example` to `backend/.env`. Configure a Firebase service-account JSON value, admin UID allowlist and allowed frontend origin. Keep backend secrets private.
3. In `backend/`, run `npm install`, then `npm start`.
4. In `frontend/`, run `npm install`, then `npm run dev`.

The backend uses `FIREBASE_SERVICE_ACCOUNT_JSON` for local service-account credentials or Application Default Credentials where configured. Never commit either credential form.

## Security notes

Read [SECURITY_IMPLEMENTATION.md](docs/SECURITY_IMPLEMENTATION.md) before configuring Firebase or hosting. In particular, do not apply Firestore rules until the backend service account is configured and verified. The Admin SDK bypasses Firestore client rules.

Existing legacy orders are retained and remain visible to allowlisted admins, but they do not have private tracking tokens. Do not generate replacement tokens for existing orders without independently verifying the customer.

## Quality checks

Frontend: `npm run build` and `npm run lint` from `frontend/`.

Backend: `npm test` from `backend/` performs a Node.js syntax check. Install dependencies with `npm install` after pulling changes; this refreshes the backend lockfile for Firebase Admin SDK and dotenv. Firebase Emulator integration tests still need to be added.
