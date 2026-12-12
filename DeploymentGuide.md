# Secure Deployment Guide

This branch changes the application from direct browser-to-Firestore access to a protected Express API. Deploy the backend and frontend together only after the security branch has been reviewed and approved for merge.

**Do not apply the new Firestore rules to the currently deployed legacy frontend.** The legacy frontend still reads and writes Firestore directly and will stop working when client access is denied.

## 1. Firebase project preparation

1. In Firebase Console, confirm the existing project is the intended project.
2. In Authentication > Sign-in method, enable Email/Password.
3. Confirm the administrator account exists in Authentication > Users and copy its UID.
4. Create or select a backend service account. Grant only the Firestore data access required by the application (for example, Cloud Datastore User / `roles/datastore.user`, subject to your organization's IAM policy).
5. Grant the backend service account Firebase Authentication Viewer (`roles/firebaseauth.viewer`) so the API can verify ID tokens with revocation checking without granting broad Authentication administration access.
6. Keep the service-account JSON private. Never put it in the repository, Netlify variables, or frontend `VITE_*` variables.

Do not change production Firestore rules yet.

## 2. Deploy the backend to Render

The repository includes `backend/render.yaml`.

1. Create a Render Web Service from the approved GitHub branch.
2. Use the `backend` root directory. The manifest sets the Node runtime, locked dependency install (`npm ci`), and `npm start`.
3. Configure these private environment variables in Render:
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON.
   - `ADMIN_UIDS`: the administrator Firebase Auth UID (comma-separated if more than one).
   - `ALLOWED_ORIGINS`: leave ready for the exact Netlify site origin; set it after the frontend site exists.
4. Confirm the service starts and `https://YOUR-API.onrender.com/api/health` returns JSON with `status: "ok"`.

Never paste the service-account JSON or private key into ChatGPT or a public issue.

## 3. Deploy the frontend to Netlify

1. Create a Netlify site from the same approved branch.
2. Set:
   - Base directory: `frontend`
   - Build command: `npm ci && npm run build`
   - Publish directory: `dist`
3. Configure the public Firebase web-app values:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
4. Set `VITE_API_URL` to the Render API URL ending in `/api`, for example `https://YOUR-API.onrender.com/api`.
5. Deploy and copy the exact Netlify origin, for example `https://your-site.netlify.app`.

Firebase web configuration is public build-time configuration. Do not place service-account credentials or administrator UID allowlists in Netlify.

## 4. Finish backend origin configuration

Set Render `ALLOWED_ORIGINS` to the exact Netlify origin (scheme and host only, no trailing slash), then redeploy/restart the backend. Confirm the frontend can reach the API and that unrelated origins are rejected.

## 5. Apply Firestore rules only after the new app is verified

The checked-in `firestore.rules` denies all direct client reads and writes. The backend uses Firebase Admin SDK and accesses Firestore server-side.

Only after all of the following are verified:
- Render health check succeeds.
- Backend service account can read and write the intended Firestore database.
- `ADMIN_UIDS` contains the correct administrator UID.
- Admin login succeeds and a non-admin account is rejected.
- Customer order creation returns a tracking code once.
- Tracking shows only limited progress fields and never customer contact details or private notes.
- Admin order listing and status updates work.

Then apply the checked-in rules to the intended Firebase project. Do not apply them to a project still serving the old direct-Firestore frontend.

## 6. Post-deployment checks

- Test a new customer order end-to-end.
- Save the private tracking code; it is shown only once and cannot be recovered.
- Confirm an invalid tracking code returns “Order not found”.
- Confirm anonymous direct Firestore reads and writes are denied.
- Confirm admin-only endpoints reject missing tokens and non-admin accounts.
- Check browser console, Render logs, and Netlify build logs for errors.
- Keep logs free of tracking tokens, customer personal data, and secrets.

## Existing orders

Legacy orders remain stored and visible to allowlisted administrators through the backend. They do not have private tracking-code hashes, so customers cannot use the new tracking flow for old orders. Do not generate replacement tracking codes without independently verifying each customer.

## Approval boundary

Automated tests and emulator checks do not prove production IAM, hosting secrets, or live Firebase configuration. Do not merge, deploy, or change production Firebase rules until the project owner explicitly approves those actions.
