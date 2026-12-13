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

The app requires Google sign-in. Firestore access is limited to the verified administrator email configured in `firestore.rules`. The root `firebase.json` configures the sign-in provider and rules; add any new hosting domain to Firebase Authentication's authorized domains before signing in from it.

### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

### 3. Start the backend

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

