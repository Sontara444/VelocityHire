# VelocityHire Technical Architecture

## System Overview

VelocityHire is a full-stack SaaS ATS (Applicant Tracking System) built with a modern JavaScript/TypeScript stack. The platform automates the hiring pipeline from job posting through offer letter using a multi-model AI pipeline, real-time communication, and a structured data layer.

**Core Stack:**
- Frontend: Next.js 14 (App Router) + Tailwind CSS + Framer Motion
- Backend: Node.js + Express.js + Zod validation
- Database: MongoDB (Mongoose ODM) via MongoDB Atlas
- Auth: JWT (access + refresh tokens) + bcrypt
- AI: Anthropic Claude (screening + interviews) + OpenAI GPT-4 (code grading) + Google Gemini (question generation)
- File Storage: AWS S3 (resumes, recordings)
- Real-time: Server-Sent Events (SSE) for live AI progress, WebSockets for interview sessions
- Email: Resend (transactional), React Email templates
- Deployment: Docker Compose (dev), AWS ECS Fargate (prod)

---

## System Architecture Diagram

```
+--------------------------------------------------+
|                  Browser / Client                |
|  Next.js 14 App Router (SSR + CSR hybrid)        |
|  React 18, Tailwind CSS, Framer Motion           |
|  Lucide React, Recharts, Monaco Editor           |
+---------------------+----------------------------+
                      |  HTTPS / REST + SSE
                      v
+---------------------+----------------------------+
|          Express.js API Server (:3001)           |
|                                                  |
|  Middleware: Helmet > CORS > Morgan > RateLimit  |
|           > express.json > authMiddleware        |
|                                                  |
|  /api/auth      /api/jobs       /api/candidates  |
|  /api/assess    /api/interviews /api/analytics   |
+-------+----------+----------+--------------------+
        |          |          |
        v          v          v
+-------+--+  +---+------+  ++-----------+
| MongoDB  |  | AI Layer |  | AWS S3     |
| Atlas    |  |          |  | (files)    |
|          |  | Claude   |  |            |
| Users    |  | GPT-4    |  | resumes/   |
| Jobs     |  | Gemini   |  | recordings/|
| Apps     |  | Whisper  |  | avatars/   |
| Assess   |  +----------+  +------------+
| Interviews              |
+-------+--+  +-----------+--+
        |     | Resend Email  |
        |     | (transact.)   |
        |     +---------------+
        v
+------------------+
| Redis (future)   |
| Bull Queue       |
| Session cache    |
+------------------+
```

---

## Directory Structure

```
velocityhire/
├── client/                          # Next.js 14 frontend
│   ├── public/
│   │   ├── fonts/
│   │   └── images/
│   ├── src/
│   │   ├── app/                     # App Router pages
│   │   │   ├── layout.tsx           # Root layout (fonts, metadata)
│   │   │   ├── page.tsx             # Landing page (/)
│   │   │   ├── (auth)/
│   │   │   │   ├── login/page.tsx
│   │   │   │   └── register/page.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── layout.tsx       # Sidebar + auth guard
│   │   │   │   ├── page.tsx         # Dashboard home
│   │   │   │   ├── jobs/
│   │   │   │   │   ├── page.tsx     # Job list
│   │   │   │   │   ├── [id]/page.tsx
│   │   │   │   │   └── new/page.tsx
│   │   │   │   ├── candidates/
│   │   │   │   │   ├── page.tsx     # Kanban / list view
│   │   │   │   │   └── [id]/page.tsx
│   │   │   │   ├── assessments/
│   │   │   │   │   ├── page.tsx
│   │   │   │   │   └── [id]/page.tsx
│   │   │   │   ├── interviews/
│   │   │   │   │   ├── page.tsx
│   │   │   │   │   └── [id]/page.tsx
│   │   │   │   ├── analytics/
│   │   │   │   │   └── page.tsx
│   │   │   │   └── settings/
│   │   │   │       └── page.tsx
│   │   │   ├── candidate/           # Candidate portal
│   │   │   │   ├── layout.tsx
│   │   │   │   ├── apply/[jobId]/page.tsx
│   │   │   │   ├── assessment/[id]/page.tsx
│   │   │   │   ├── interview/[id]/page.tsx
│   │   │   │   └── status/page.tsx
│   │   │   └── proctoring/
│   │   │       └── [interviewId]/page.tsx
│   │   ├── components/
│   │   │   ├── ui/                  # Base design system components
│   │   │   │   ├── Button.tsx
│   │   │   │   ├── Badge.tsx
│   │   │   │   ├── Card.tsx
│   │   │   │   ├── Input.tsx
│   │   │   │   ├── Modal.tsx
│   │   │   │   ├── Spinner.tsx
│   │   │   │   ├── Progress.tsx
│   │   │   │   └── Skeleton.tsx
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Navbar.tsx
│   │   │   │   └── PageHeader.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── StatCard.tsx
│   │   │   │   ├── PipelineChart.tsx
│   │   │   │   ├── RecentActivity.tsx
│   │   │   │   └── AIInsightsBanner.tsx
│   │   │   ├── candidates/
│   │   │   │   ├── CandidateCard.tsx
│   │   │   │   ├── CandidateTable.tsx
│   │   │   │   ├── ScoreBreakdown.tsx
│   │   │   │   ├── ResumeViewer.tsx
│   │   │   │   └── KanbanBoard.tsx
│   │   │   ├── assessment/
│   │   │   │   ├── MCQQuestion.tsx
│   │   │   │   ├── CodeEditor.tsx
│   │   │   │   ├── Timer.tsx
│   │   │   │   └── AssessmentResult.tsx
│   │   │   └── interview/
│   │   │       ├── VideoRoom.tsx
│   │   │       ├── AIInterviewer.tsx
│   │   │       ├── ProctorOverlay.tsx
│   │   │       └── TranscriptPanel.tsx
│   │   ├── hooks/
│   │   │   ├── useAuth.ts
│   │   │   ├── useJobs.ts
│   │   │   ├── useCandidates.ts
│   │   │   ├── useSSE.ts
│   │   │   └── useLocalStorage.ts
│   │   ├── lib/
│   │   │   ├── api.ts               # Fetch wrapper with auth headers
│   │   │   ├── auth.ts              # Token management
│   │   │   └── utils.ts             # cn(), formatDate(), etc.
│   │   └── types/
│   │       ├── api.types.ts
│   │       ├── candidate.types.ts
│   │       ├── job.types.ts
│   │       └── assessment.types.ts
│   ├── next.config.js
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── package.json
│
├── server/                          # Express.js backend
│   ├── src/
│   │   ├── index.ts                 # Entry point, server bootstrap
│   │   ├── app.ts                   # Express app setup, middleware chain
│   │   ├── config/
│   │   │   ├── db.ts                # MongoDB connection
│   │   │   ├── env.ts               # Zod-validated env vars
│   │   │   └── constants.ts         # Rate limits, score weights, etc.
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts   # JWT verification
│   │   │   ├── rbac.middleware.ts   # requireRole()
│   │   │   ├── validate.middleware.ts # Zod schema validation
│   │   │   ├── rateLimit.middleware.ts
│   │   │   └── error.middleware.ts  # Global error handler
│   │   ├── routes/
│   │   │   ├── index.ts             # Router aggregator
│   │   │   ├── auth.routes.ts
│   │   │   ├── jobs.routes.ts
│   │   │   ├── candidates.routes.ts
│   │   │   ├── assessments.routes.ts
│   │   │   ├── interviews.routes.ts
│   │   │   └── analytics.routes.ts
│   │   ├── controllers/
│   │   │   ├── auth.controller.ts
│   │   │   ├── jobs.controller.ts
│   │   │   ├── candidates.controller.ts
│   │   │   ├── assessments.controller.ts
│   │   │   ├── interviews.controller.ts
│   │   │   └── analytics.controller.ts
│   │   ├── services/
│   │   │   ├── ai/
│   │   │   │   ├── resume.scorer.ts    # Claude API integration
│   │   │   │   ├── ranker.service.ts   # Batch candidate ranking
│   │   │   │   ├── interview.ai.ts     # AI interview pipeline
│   │   │   │   ├── code.grader.ts      # GPT-4 code evaluation
│   │   │   │   ├── question.gen.ts     # Gemini question generation
│   │   │   │   └── recommendation.ts   # Hiring recommendation engine
│   │   │   ├── storage.service.ts      # S3 upload/download
│   │   │   ├── email.service.ts        # Resend integration
│   │   │   └── proctoring.service.ts   # Behavioral analysis
│   │   ├── models/
│   │   │   ├── User.model.ts
│   │   │   ├── Organization.model.ts
│   │   │   ├── Job.model.ts
│   │   │   ├── Application.model.ts
│   │   │   ├── Assessment.model.ts
│   │   │   └── Interview.model.ts
│   │   └── utils/
│   │       ├── jwt.util.ts
│   │       ├── bcrypt.util.ts
│   │       ├── pdf.parser.ts
│   │       └── response.util.ts
│   ├── tsconfig.json
│   └── package.json
│
├── docker-compose.yml
├── docker-compose.prod.yml
├── .env.example
├── Design.md
└── ARCHITECTURE.md
```

---

## Frontend Architecture (Next.js 14)

### App Router Structure

Next.js 14 App Router is used for all routing. Server Components are the default; Client Components are opted in with `'use client'` only when state, hooks, or browser APIs are needed.

| Route | Auth | Component Strategy | Description |
|-------|------|--------------------|-------------|
| `/` | Public | Server Component | Landing page, static render |
| `/login` | Redirect if authed | Client Component | Auth form with JWT handling |
| `/register` | Redirect if authed | Client Component | Org + user setup |
| `/dashboard` | Auth required | Layout + Server | Overview stats fetched server-side |
| `/dashboard/jobs` | Auth required | Client Component | Job list with filters |
| `/dashboard/jobs/[id]` | Auth required | Mixed | Job detail, application pipeline |
| `/dashboard/candidates` | Auth required | Client Component | Kanban board (client-heavy) |
| `/dashboard/candidates/[id]` | Auth required | Client Component | Full candidate profile + AI scores |
| `/dashboard/assessments` | Auth required | Client Component | Assessment management |
| `/dashboard/interviews` | Auth required | Client Component | Interview schedule |
| `/dashboard/analytics` | Auth required | Server + Client | Charts need client, data fetched server |
| `/dashboard/settings` | Auth required | Client Component | Org settings, billing |
| `/candidate/apply/[jobId]` | Public | Client Component | Candidate application form |
| `/candidate/assessment/[id]` | Candidate token | Client Component | Timed assessment, no copy-paste |
| `/candidate/interview/[id]` | Candidate token | Client Component | WebRTC video + AI interviewer |
| `/candidate/status` | Candidate token | Server Component | Application status tracking |
| `/proctoring/[interviewId]` | Recruiter only | Client Component | Proctoring report with video replay |

### Authentication Architecture

Routes under `/dashboard/**` use a middleware check in `middleware.ts` at the root. The middleware reads the JWT from `Authorization` header (stored in a secure httpOnly cookie after login). Failed auth redirects to `/login?redirect=<original-path>`. Candidate-facing routes use short-lived signed tokens sent via email link, not the recruiter JWT.

```typescript
// middleware.ts
export function middleware(request: NextRequest) {
  const token = request.cookies.get('vh_access_token')?.value;
  const isProtected = request.nextUrl.pathname.startsWith('/dashboard');
  if (isProtected && !token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
}
```

### State Management

VelocityHire deliberately avoids Redux, Zustand, or Jotai to keep the bundle lean and cognitive overhead low. State is managed at the appropriate level:

- **Local state:** `useState` for UI toggles, form fields, modal visibility
- **Shared page state:** `useContext` with a `DashboardContext` provider for active job, selected candidates, filters
- **Server data:** Custom hooks using native `fetch` + `useSWR` pattern with stale-while-revalidate
- **Optimistic updates:** Applied at the hook level before the API response confirms

```typescript
// hooks/useCandidates.ts
export function useCandidates(jobId: string) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/candidates?jobId=${jobId}`)
      .then(res => { setCandidates(res.data); setLoading(false); });
  }, [jobId]);

  const advance = async (candidateId: string, stage: Stage) => {
    // Optimistic update
    setCandidates(prev => prev.map(c =>
      c._id === candidateId ? { ...c, stage } : c
    ));
    await api.patch(`/candidates/${candidateId}`, { stage });
  };

  return { candidates, loading, advance };
}
```

### Performance Optimizations

- `next/image` for all images — automatic WebP conversion, lazy loading, size hints
- Dynamic imports for heavy components: `dynamic(() => import('@/components/assessment/CodeEditor'), { ssr: false })` for Monaco Editor (~2MB), Recharts, and the video room
- Framer Motion `viewport={{ once: true }}` prevents re-triggering animations on scroll back
- `React.memo()` on `CandidateCard` and `MCQQuestion` to prevent re-renders during assessment
- Route prefetching via `<Link prefetch>` on dashboard nav items
- Server Components for all data-heavy pages (analytics, job detail) — data fetched at build/request time without client JS

---

## Backend Architecture (Node.js + Express)

### Middleware Stack (ordered)

```typescript
// app.ts — middleware registered in this exact order
app.use(helmet());                    // 1. Security headers (CSP, HSTS, etc.)
app.use(cors(corsOptions));           // 2. CORS whitelist
app.use(morgan('combined'));          // 3. HTTP request logging
app.use(generalRateLimit);           // 4. 100 req / 15 min per IP
app.use(express.json({ limit: '10mb' }));  // 5. Body parsing
app.use(express.urlencoded({ extended: true }));
app.use('/api/auth', authRateLimit, authRouter);  // 6. Auth routes (10 req/hr)
app.use('/api', authenticate, router);             // 7. Protected routes
app.use(errorHandler);               // 8. Global error handler
```

### API Design Principles

- RESTful resource naming: `/api/jobs`, `/api/jobs/:id/applications`
- All endpoints versioned implicitly at `/api` — v2 will be `/api/v2`
- JSON responses follow envelope pattern: `{ success, data, error, meta }`
- Pagination via `?page=1&limit=20` with `meta.total`, `meta.pages` in response
- Filtering via query strings: `?stage=screening&score_min=70`
- Sorting: `?sort=score&order=desc`
- Field selection: `?fields=name,email,score` (future optimization)
- HTTP status codes used correctly: 200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500

### Authentication Flow

```
POST /api/auth/login
  ├── Validate body with Zod (email, password required)
  ├── Find user by email in MongoDB
  ├── If not found → 401 (intentionally vague: "Invalid credentials")
  ├── bcrypt.compare(password, user.passwordHash)
  ├── If mismatch → 401
  ├── Generate access token (JWT, 15min expiry)
  ├── Generate refresh token (JWT, 7d expiry, stored in DB)
  ├── Set httpOnly cookie: vh_access_token
  ├── Return: { accessToken, user: { id, name, email, role, orgId } }

POST /api/auth/refresh
  ├── Read refresh token from cookie or body
  ├── Verify JWT signature and expiry
  ├── Check token exists in DB (not revoked)
  ├── Issue new access token (15min)
  ├── Rotate refresh token (new 7d token, invalidate old)
  └── Return: { accessToken }

authMiddleware (on protected routes)
  ├── Extract Bearer token from Authorization header
  ├── jwt.verify(token, JWT_SECRET)
  ├── Attach req.user = { id, orgId, role }
  └── Call next() or return 401

requireRole('admin') (RBAC)
  ├── Check req.user.role === 'admin' (or array includes)
  └── Return 403 if insufficient permissions
```

### Input Validation with Zod

Every route has a Zod schema. The `validate` middleware runs schemas before controllers:

```typescript
// schemas/job.schema.ts
export const CreateJobSchema = z.object({
  title: z.string().min(3).max(100),
  description: z.string().min(50).max(5000),
  requirements: z.array(z.string()).min(1).max(20),
  location: z.string().optional(),
  salaryMin: z.number().positive().optional(),
  salaryMax: z.number().positive().optional(),
  type: z.enum(['full-time', 'part-time', 'contract', 'remote']),
});

// routes/jobs.routes.ts
router.post('/', validate(CreateJobSchema), jobController.create);
```

---

## Database Schema (MongoDB)

### Collections Overview

```
Users ──────────────── Organizations (many-to-one)
  │
  └── created Jobs ────── Applications ──── Assessments (one-to-one)
        │                       │
        │                       └── Interviews (one-to-one)
        │
        └── Assessment Templates (reusable per org)
```

### User Model

```typescript
const UserSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  name: { type: String, required: true },
  role: { type: String, enum: ['admin', 'recruiter', 'viewer'], default: 'recruiter' },
  orgId: { type: ObjectId, ref: 'Organization', required: true },
  refreshTokens: [{ token: String, expiresAt: Date }],
  lastLoginAt: Date,
  createdAt: { type: Date, default: Date.now },
});
```

### Organization Model

```typescript
const OrganizationSchema = new Schema({
  name: { type: String, required: true },
  domain: String,
  logo: String,                        // S3 URL
  plan: { type: String, enum: ['starter', 'growth', 'enterprise'], default: 'starter' },
  limits: {
    activeJobs: Number,                // 50 / unlimited
    candidatesPerMonth: Number,        // 500 / 2000 / unlimited
    aiInterviewsPerMonth: Number,
  },
  usage: {
    candidatesThisMonth: { type: Number, default: 0 },
    aiInterviewsThisMonth: { type: Number, default: 0 },
    resetAt: Date,
  },
  createdAt: { type: Date, default: Date.now },
});
```

### Job Model

```typescript
const JobSchema = new Schema({
  orgId: { type: ObjectId, ref: 'Organization', required: true },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  description: String,
  requirements: [String],
  skills: [String],
  location: String,
  type: { type: String, enum: ['full-time', 'part-time', 'contract', 'remote'] },
  salary: { min: Number, max: Number, currency: { type: String, default: 'USD' } },
  status: { type: String, enum: ['draft', 'active', 'paused', 'closed'], default: 'draft' },
  assessmentTemplateId: { type: ObjectId, ref: 'Assessment' },
  pipeline: {
    stages: [{ name: String, order: Number, autoAdvance: Boolean }],
  },
  applicationCount: { type: Number, default: 0 },
  publishedAt: Date,
  closedAt: Date,
  createdAt: { type: Date, default: Date.now },
});
```

### Application Model

```typescript
const ApplicationSchema = new Schema({
  jobId: { type: ObjectId, ref: 'Job', required: true },
  orgId: { type: ObjectId, ref: 'Organization', required: true },
  candidate: {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: String,
    linkedIn: String,
    location: String,
  },
  resume: {
    originalName: String,
    s3Key: String,
    s3Url: String,
    uploadedAt: Date,
    textContent: String,              // Extracted plain text
  },
  stage: {
    type: String,
    enum: ['applied', 'screening', 'assessment', 'interview', 'offer', 'hired', 'rejected'],
    default: 'applied',
  },
  scores: {
    resume: {
      overall: Number,               // 0-100
      skills: Number,
      experience: Number,
      education: Number,
      analysis: {
        strengths: [String],
        weaknesses: [String],
        summary: String,
      },
      scoredAt: Date,
      model: String,                 // 'claude-3-5-sonnet-20241022'
    },
    assessment: {
      overall: Number,
      mcq: Number,
      coding: Number,
      gradedAt: Date,
    },
    interview: {
      overall: Number,
      communication: Number,
      technical: Number,
      problemSolving: Number,
      cultureFit: Number,
      completedAt: Date,
    },
    composite: Number,               // Weighted aggregate
  },
  recommendation: {
    decision: { type: String, enum: ['strong_hire', 'hire', 'maybe', 'no_hire'] },
    fitPercentage: Number,
    summary: String,
    riskFlags: [String],
    generatedAt: Date,
  },
  recruiterNotes: String,
  rejectionReason: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
```

### Assessment Model

```typescript
const AssessmentSchema = new Schema({
  jobId: { type: ObjectId, ref: 'Job' },
  orgId: { type: ObjectId, ref: 'Organization', required: true },
  applicationId: { type: ObjectId, ref: 'Application' },
  isTemplate: { type: Boolean, default: false },
  title: String,
  duration: Number,                  // minutes
  questions: [{
    type: { type: String, enum: ['mcq', 'coding', 'text'] },
    prompt: String,
    options: [String],               // MCQ only
    correctOption: Number,           // MCQ only (index, not exposed to candidate)
    language: String,                // coding: 'javascript' | 'python' | 'java'
    testCases: [{
      input: String,
      expectedOutput: String,
      hidden: Boolean,
    }],
    points: { type: Number, default: 10 },
  }],
  candidateAnswers: [{
    questionIndex: Number,
    selectedOption: Number,          // MCQ
    code: String,                    // coding
    textAnswer: String,              // text
    timeTaken: Number,               // seconds
    testCaseResults: [{ passed: Boolean, output: String }],
  }],
  status: { type: String, enum: ['pending', 'in_progress', 'completed', 'expired'], default: 'pending' },
  startedAt: Date,
  completedAt: Date,
  accessToken: String,              // Short-lived candidate token
  createdAt: { type: Date, default: Date.now },
});
```

### Interview Model

```typescript
const InterviewSchema = new Schema({
  applicationId: { type: ObjectId, ref: 'Application', required: true },
  jobId: { type: ObjectId, ref: 'Job', required: true },
  orgId: { type: ObjectId, ref: 'Organization', required: true },
  type: { type: String, enum: ['ai', 'live'], default: 'ai' },
  questions: [{
    text: String,
    generatedBy: String,             // 'gemini-1.5-pro'
    category: String,                // 'technical' | 'behavioral' | 'situational'
    expectedKeywords: [String],
  }],
  transcript: [{
    speaker: { type: String, enum: ['ai', 'candidate'] },
    text: String,
    timestamp: Number,               // seconds from start
    confidence: Number,              // Whisper confidence score
  }],
  proctoring: {
    tabSwitches: { type: Number, default: 0 },
    facesDetected: [{ timestamp: Number, count: Number }],
    noFaceTimestamps: [Number],
    suspiciousEvents: [{ type: String, timestamp: Number, severity: String }],
    overallRiskLevel: { type: String, enum: ['low', 'medium', 'high'] },
  },
  recording: {
    s3Key: String,
    duration: Number,
    thumbnailKey: String,
  },
  analysis: {
    communication: Number,
    technical: Number,
    problemSolving: Number,
    cultureFit: Number,
    overall: Number,
    keyMoments: [{ timestamp: Number, label: String, sentiment: String }],
    summary: String,
    model: String,
  },
  status: { type: String, enum: ['scheduled', 'in_progress', 'completed', 'cancelled'], default: 'scheduled' },
  scheduledAt: Date,
  startedAt: Date,
  completedAt: Date,
  accessToken: String,
  createdAt: { type: Date, default: Date.now },
});
```

### Key MongoDB Indexes

```typescript
// Users
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ orgId: 1 });

// Jobs
JobSchema.index({ orgId: 1, status: 1 });
JobSchema.index({ orgId: 1, createdAt: -1 });

// Applications
ApplicationSchema.index({ jobId: 1, stage: 1 });
ApplicationSchema.index({ orgId: 1, createdAt: -1 });
ApplicationSchema.index({ 'candidate.email': 1, jobId: 1 }, { unique: true });
ApplicationSchema.index({ 'scores.composite': -1, jobId: 1 });

// Assessments
AssessmentSchema.index({ applicationId: 1 }, { unique: true, sparse: true });
AssessmentSchema.index({ accessToken: 1 }, { sparse: true });

// Interviews
InterviewSchema.index({ applicationId: 1 });
InterviewSchema.index({ accessToken: 1 }, { sparse: true });
```

---

## AI Pipeline Architecture

### 1. Resume Scoring Pipeline

**Input:** Resume PDF (S3 URL) + Job Description text

**Process:**
1. Download PDF from S3, extract text using `pdf-parse`
2. Clean and truncate text to 4000 tokens if needed
3. Send to Claude API with structured system prompt:
   ```
   You are an expert technical recruiter. Score this resume against the job description.
   Return ONLY valid JSON: { score: number, skills: number, experience: number,
   education: number, strengths: string[], weaknesses: string[], summary: string }
   Score scale: 0-100. Be calibrated — a 90+ means the candidate is exceptional.
   ```
4. Parse JSON response and validate with Zod
5. Store structured result in `Application.scores.resume`
6. Emit SSE event to client: `{ event: 'resume_scored', data: { applicationId, score } }`

**Output:** `{ overall, skills, experience, education, strengths[], weaknesses[], summary }`

**Model:** `claude-3-5-sonnet-20241022` — best balance of quality and speed for this task

### 2. Candidate Ranking Pipeline

**Input:** Array of Application IDs for a job + Job requirements

**Process:**
1. Fetch all applications with resume scores from MongoDB
2. For unscored resumes, trigger scoring pipeline first
3. Apply weighted ranking formula:
   - Skills match: 40%
   - Experience level: 30%
   - Education: 15%
   - Resume quality signal: 15%
4. Sort by composite score descending
5. Batch-update `Application.scores.composite` for all candidates

**Output:** Ordered array of `{ applicationId, rank, compositeScore, recommendation }`

### 3. AI Interview Pipeline

**Input:** Candidate name, resume summary, job requirements, interview config

**Process:**

**Phase 1 — Question Generation (Gemini 1.5 Pro)**
```
Generate 8-10 interview questions for a [role] candidate.
Mix: 3 technical, 3 behavioral, 2 situational, 1-2 culture fit.
Return JSON: { questions: [{ text, category, expectedKeywords[] }] }
```

**Phase 2 — Real-time Interview (during session)**
1. Candidate speaks → browser sends audio chunks via WebSocket
2. Audio transcribed using OpenAI Whisper API
3. Transcript segments sent to Claude for real-time analysis
4. AI generates follow-up questions based on candidate responses
5. Proctoring service monitors: face detection via MediaPipe, tab visibility, audio levels

**Phase 3 — Post-interview Analysis (Claude)**
- Full transcript sent with scoring rubric
- Returns dimension scores: communication, technical, problem-solving, culture fit
- Identifies key moments, quotes, and red flags

**Output:** Full `Interview` document with analysis, scores, proctoring report

### 4. Assessment Auto-grading

**MCQ Grading (immediate, no AI):**
```typescript
const mcqScore = questions.reduce((acc, q, i) => {
  const isCorrect = candidateAnswers[i]?.selectedOption === q.correctOption;
  return acc + (isCorrect ? q.points : 0);
}, 0);
```

**Coding Grading (GPT-4):**
1. Run candidate code against visible test cases in sandboxed Node.js process
2. Check hidden test cases in isolated Docker container (security requirement)
3. Send code + test results to GPT-4:
   ```
   Evaluate this code submission for correctness, efficiency, and style.
   Test results: [passed: 7/10]. Return JSON: { score, correctness, efficiency, style, feedback }
   ```
4. Combine automated test score (70%) + GPT-4 quality score (30%)

**Output:** `{ overall, mcq, coding, perQuestion: [{ score, feedback }] }`

### 5. Hiring Recommendation Engine

**Input:** Completed Application with all three scores

**Weights:**
- Resume Score: 30%
- Assessment Score: 35%
- Interview Score: 35%

**Process:**
```typescript
const composite = (
  (scores.resume.overall * 0.30) +
  (scores.assessment.overall * 0.35) +
  (scores.interview.overall * 0.35)
);

const decision = composite >= 80 ? 'strong_hire'
               : composite >= 70 ? 'hire'
               : composite >= 55 ? 'maybe'
               : 'no_hire';
```

Then send composite data to Claude for a human-readable summary and risk flag generation.

**Output:** `{ decision, fitPercentage, summary, riskFlags[] }`

---

## API Endpoints Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/auth/register | Public | Create org + admin user |
| POST | /api/auth/login | Public | Authenticate, get tokens |
| POST | /api/auth/refresh | Cookie | Refresh access token |
| POST | /api/auth/logout | Auth | Revoke refresh token |
| GET | /api/auth/me | Auth | Get current user profile |
| GET | /api/jobs | Auth | List org's jobs (paginated, filtered) |
| POST | /api/jobs | Auth | Create new job posting |
| GET | /api/jobs/:id | Auth | Get job detail |
| PATCH | /api/jobs/:id | Auth | Update job |
| DELETE | /api/jobs/:id | Admin | Delete job |
| PATCH | /api/jobs/:id/publish | Auth | Publish draft job |
| GET | /api/jobs/:id/applications | Auth | Get applications for job |
| GET | /api/candidates | Auth | List all candidates (filtered) |
| GET | /api/candidates/:id | Auth | Get candidate detail + scores |
| PATCH | /api/candidates/:id/stage | Auth | Advance/change pipeline stage |
| POST | /api/candidates/:id/score | Auth | Trigger AI resume scoring |
| POST | /api/candidates/rank | Auth | Rank all candidates for a job |
| GET | /api/assessments | Auth | List assessment templates |
| POST | /api/assessments | Auth | Create assessment template |
| GET | /api/assessments/:id | Auth | Get assessment detail |
| POST | /api/assessments/send | Auth | Send assessment to candidate |
| GET | /api/assessments/:id/result | Auth | Get candidate's result |
| GET | /api/candidate/assessment/:token | Token | Candidate: load assessment |
| POST | /api/candidate/assessment/:token/submit | Token | Candidate: submit answers |
| GET | /api/interviews | Auth | List interviews |
| POST | /api/interviews | Auth | Schedule AI interview |
| GET | /api/interviews/:id | Auth | Get interview + analysis |
| GET | /api/interviews/:id/proctoring | Auth | Get proctoring report |
| GET | /api/candidate/interview/:token | Token | Candidate: load interview |
| POST | /api/candidate/interview/:token/start | Token | Start interview session |
| POST | /api/candidate/interview/:token/end | Token | End and trigger analysis |
| GET | /api/analytics/overview | Auth | Dashboard stats |
| GET | /api/analytics/pipeline | Auth | Stage conversion funnel |
| GET | /api/analytics/time-to-hire | Auth | Hiring velocity metrics |
| GET | /api/analytics/ai-accuracy | Auth | AI score vs. hire outcome |

---

## Security Architecture

### Layers of Defense

1. **Helmet.js** — Sets `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, removes `X-Powered-By`

2. **CORS** — Whitelist: `['https://app.velocityhire.com', 'https://velocityhire.com']`. Development adds `localhost:3000`. No wildcard origins.

3. **Rate Limiting:**
   - General: 100 requests per 15 minutes per IP
   - Auth endpoints: 10 requests per hour per IP (prevents brute force)
   - AI endpoints: 20 requests per minute per org (prevents abuse)
   - File upload: 10 uploads per hour per user

4. **JWT Security:**
   - Access tokens: 15-minute expiry, HS256 signed with 256-bit secret
   - Refresh tokens: 7-day expiry, stored in MongoDB (enables revocation)
   - Refresh token rotation: each use issues a new refresh token and invalidates the old
   - Tokens never stored in localStorage — httpOnly cookies only

5. **Password Security:** bcrypt with rounds: 12 (takes ~250ms per hash)

6. **Input Validation:** Zod schemas on all routes. Mongoose schema validation as second layer. No raw query construction.

7. **File Upload Security:**
   - Type validation: only `application/pdf` for resumes
   - Size limit: 10MB per file
   - Virus scanning: ClamAV scan via Lambda before processing
   - Files stored in S3 with random UUID key names, not original filenames
   - Pre-signed URLs with 1-hour expiry for downloads

8. **Environment Variables:** All secrets in `.env` files, never committed. Validated on startup via Zod.

9. **Candidate Token Security:** Assessment/interview access tokens are UUIDs signed with HMAC, time-limited (48h), single-use after completion.

---

## User Flows

### Recruiter Flow

1. Register organization and create recruiter account
2. Complete org profile (logo, team members, billing)
3. Create job posting: title, description, requirements, skills
4. Optionally attach an assessment template or create one
5. Publish job → receive shareable application link
6. As candidates apply: auto-screening triggers immediately on submission
7. View AI-ranked candidate list with score breakdowns
8. Advance top candidates to assessment stage → system sends assessment link via email
9. Review assessment results and auto-graded scores
10. Advance to AI interview → system schedules and sends interview link
11. Review proctoring report + AI interview analysis
12. Move to offer or reject → system sends templated emails
13. Track hiring velocity and AI accuracy in analytics dashboard

### Candidate Flow

1. Receive job link or find via job board
2. Fill application form: name, email, phone, LinkedIn, location
3. Upload resume (PDF, max 10MB)
4. Submit → receive confirmation email with status link
5. If advanced: receive assessment link via email
6. Complete timed assessment (no copy-paste, tab-switch monitored)
7. If advanced: receive AI interview link with instructions
8. Complete AI video interview from browser (no download required)
9. Check status page for updates
10. Receive outcome email (advance or rejection with or without feedback)

---

## Deployment Architecture

### Docker Compose (Development)

```yaml
version: '3.9'
services:
  frontend:
    build: ./client
    ports: ['3000:3000']
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:3001
    volumes:
      - ./client:/app
      - /app/node_modules
    depends_on: [backend]

  backend:
    build: ./server
    ports: ['3001:3001']
    environment:
      - MONGO_URI=mongodb://mongo:27017/velocityhire
      - JWT_SECRET=${JWT_SECRET}
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - GOOGLE_AI_API_KEY=${GOOGLE_AI_API_KEY}
      - AWS_ACCESS_KEY_ID=${AWS_ACCESS_KEY_ID}
      - AWS_SECRET_ACCESS_KEY=${AWS_SECRET_ACCESS_KEY}
      - AWS_S3_BUCKET=${AWS_S3_BUCKET}
      - RESEND_API_KEY=${RESEND_API_KEY}
    volumes:
      - ./server:/app
      - /app/node_modules
    depends_on: [mongo]

  mongo:
    image: mongo:7.0
    ports: ['27017:27017']
    volumes:
      - mongo_data:/data/db

volumes:
  mongo_data:
```

### Environment Variables

```bash
# Server
NODE_ENV=production
PORT=3001
MONGO_URI=mongodb+srv://...@cluster.mongodb.net/velocityhire

# Auth
JWT_SECRET=<256-bit random hex>
JWT_REFRESH_SECRET=<different 256-bit random hex>
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# AI Services
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GOOGLE_AI_API_KEY=AIza...

# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_BUCKET=velocityhire-uploads
AWS_CLOUDFRONT_URL=https://cdn.velocityhire.com

# Email
RESEND_API_KEY=re_...
EMAIL_FROM=noreply@velocityhire.com

# Client
NEXT_PUBLIC_API_URL=https://api.velocityhire.com
NEXT_PUBLIC_APP_URL=https://app.velocityhire.com

# Feature Flags
ENABLE_AI_INTERVIEWS=true
ENABLE_PROCTORING=true
```

### CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/deploy.yml
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install dependencies
        run: npm ci --workspaces
      - name: Run tests
        run: npm test --workspaces
      - name: Type check
        run: npm run typecheck --workspaces
      - name: Lint
        run: npm run lint --workspaces

  build-and-push:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
      - name: Login to ECR
        uses: aws-actions/amazon-ecr-login@v2
      - name: Build and push frontend
        run: |
          docker build -t $ECR_REGISTRY/vh-frontend:$GITHUB_SHA ./client
          docker push $ECR_REGISTRY/vh-frontend:$GITHUB_SHA
      - name: Build and push backend
        run: |
          docker build -t $ECR_REGISTRY/vh-backend:$GITHUB_SHA ./server
          docker push $ECR_REGISTRY/vh-backend:$GITHUB_SHA

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
      - name: Update ECS service (frontend)
        run: aws ecs update-service --cluster vh-prod --service vh-frontend --force-new-deployment
      - name: Update ECS service (backend)
        run: aws ecs update-service --cluster vh-prod --service vh-backend --force-new-deployment
      - name: Wait for stability
        run: aws ecs wait services-stable --cluster vh-prod --services vh-frontend vh-backend
```

---

## Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| LCP (Largest Contentful Paint) | < 1.5s | Core Web Vitals |
| FID (First Input Delay) | < 50ms | Core Web Vitals |
| CLS (Cumulative Layout Shift) | < 0.05 | Core Web Vitals |
| API response (cached/DB reads) | < 200ms | p95 |
| API response (writes) | < 500ms | p95 |
| AI resume scoring (single) | < 8s | End-to-end |
| AI resume scoring (batch, 20 resumes) | < 30s | End-to-end |
| Dashboard initial render | < 100ms | Time to interactive |
| Assessment load | < 300ms | Page ready |
| Interview WebSocket connect | < 2s | Connection established |

---

## Scalability Considerations

### Current Architecture Limits (V1)

- Single Express instance handles ~500 concurrent connections
- MongoDB Atlas M10 tier: ~1000 IOPS, sufficient for < 10k candidates/month
- AI calls are the primary bottleneck — Claude API rate limits apply per org key

### Short-term Scaling (V1.5, ~10k users)

- Add Redis for JWT blacklisting (currently DB-based) and session caching
- Add Bull queue for AI pipeline jobs — prevent timeout on long-running AI tasks
- CDN (CloudFront) for all static assets and resume downloads
- Read replicas on MongoDB for analytics queries

### Medium-term Scaling (V2, ~100k users)

- Horizontal scaling: Node.js services behind ALB with auto-scaling groups
- Separate microservices: AI service isolated from main API (different rate limits, scaling needs)
- Bull queues with Redis for all async work (scoring, email, analysis)
- MongoDB Atlas dedicated cluster with sharding on `orgId`
- WebSocket server separated using socket.io with Redis adapter for multi-instance pub/sub

### Long-term (Enterprise, multi-region)

- Kubernetes (EKS) for container orchestration
- Multi-region deployment with Route 53 latency-based routing
- Dedicated AI inference endpoints via AWS Bedrock (for Claude) to avoid cold starts
- Separate analytics database (ClickHouse or Redshift) for reporting queries
- SAML/SSO integration via Auth0 or WorkOS for enterprise customers
