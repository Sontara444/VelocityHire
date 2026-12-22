# VelocityHire

VelocityHire is a full-stack SaaS Applicant Tracking System (ATS) that automates the hiring pipeline — from job posting through offer letter — using a multi-model AI pipeline for resume screening, assessments, and interviews

## Stack

- **Frontend:** Next.js 14 (App Router), React 18, Tailwind CSS, Framer Motion
- **Backend:** Node.js, Express.js, Zod validation
- **Database:** MongoDB (Mongoose ODM) via MongoDB Atlas
- **Auth:** JWT (access + refresh tokens) + bcrypt
- **AI:** Anthropic Claude (screening + interviews), OpenAI GPT-4 (code grading), Google Gemini (question generation)
- **File storage:** AWS S3
- **Real-time:** Server-Sent Events (AI progress), WebSockets (interview sessions)
- **Email:** Resend + React Email templates

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full system design and [Design.md](Design.md) for the design system.

## Project structure

```
velocityhire/
├── client/    # Next.js frontend
└── server/    # Express API server
```

## Getting started

### Prerequisites

- Node.js 20+
- MongoDB (local instance or Atlas connection string)

### Server

```bash
cd server
cp .env.example .env   # fill in MongoDB URI, JWT secret, and AI API keys
npm install
npm run dev             # starts the API on http://localhost:3001
```

### Client

```bash
cd client
npm install
npm run dev             # starts the app on http://localhost:3000
```

## Environment variables

See [server/.env.example](server/.env.example) for the required server variables (MongoDB URI, JWT secret, Anthropic/OpenAI/Google AI keys, client URL).
