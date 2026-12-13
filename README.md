# Custom Gift Order Tracker

A full-stack web application for managing custom gift orders, monitoring production progress, and keeping order information organized.

## Features

- **Dashboard:** View order analytics and charts.
- **Order management:** Create, view, and filter custom gift orders.
- **Production tracking:** Follow each order's progress through its status timeline.
- **CSV export:** Download order information for reporting.
- **Print support:** Print individual order details.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React 19, Vite, React Router |
| Backend | Node.js, Express |
| Database | Firebase Firestore |
| Charts | Recharts |
| Notifications and icons | React Hot Toast, Lucide React |

## Project Structure

```text
custom-gift-order-tracker/
├── frontend/   # React + Vite application
├── backend/    # Express server and health-check endpoint
├── README.md
├── README-Project.md
└── DeploymentGuide.md
```

## Getting Started

### Prerequisites

- Node.js and npm
- A Firebase project with Firestore enabled

### 1. Configure Firebase

Create a Firebase project and configure the frontend environment variables using the variable names documented in `frontend/.env.example`. Keep private credentials out of Git and never commit a real `.env` file.


### 2. Enable secure administrator access

The frontend uses Firebase Email/Password Authentication. There is no public sign-up form; create administrator accounts yourself in Firebase Console.

1. Open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
2. Open **Authentication → Users → Add user** and create the administrator account. Keep the password private.
3. Open that user in the Users list and copy the user's **UID**.
4. Open **Firestore Database → Data**. Create a collection named `admins` and a document whose document ID is exactly the administrator UID. Add a field `role` with string value `admin`.
5. Open **Firestore Database → Rules**. Copy the contents of the repository's `firestore.rules` file into the editor and click **Publish**.

The rules allow order access only when the signed-in user's UID has a matching document in `admins`. Client-side users cannot create or modify administrator records. Do not replace these rules with public read/write access.

After the frontend deploys, open the app and sign in with the administrator email and password created in step 2.

### 3. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

### 4. Start the backend

In a second terminal:

```bash
cd backend
npm install
npm start
```

The frontend and backend run as separate processes. Use the local URLs printed by the development server and backend when they start.

## Build and Quality Checks

From the frontend directory:

```bash
npm run build
npm run lint
```

The backend package currently does not define an automated test suite.

## Deployment

Deployment instructions are maintained separately in [DeploymentGuide.md](./DeploymentGuide.md). This README describes local development and does not imply that a new deployment has been performed.

## Project

Created as a practical full-stack project to manage custom gift orders and production status.

- **GitHub:** [irfanmikky-coder](https://github.com/irfanmikky-coder)
