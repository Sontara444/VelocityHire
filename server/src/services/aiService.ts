import Anthropic from '@anthropic-ai/sdk'
import { GoogleGenerativeAI } from '@google/generative-ai'
import OpenAI from 'openai'
import { v4 as uuidv4 } from 'uuid'

// Types
export interface ResumeAnalysisResult {
  score: number
  skills: string[]
  strengths: string[]
  weaknesses: string[]
  recommendation: string
  fitScore: number
  risks: string[]
}

export interface InterviewScores {
  communication: number
  technical: number
  behavioral: number
  overall: number
  confidence: number
}

export interface InterviewAnalysisResult {
  scores: InterviewScores
  questionScores?: number[]
  insights: string[]
  recommendation: string
  strengths: string[]
  areasForImprovement: string[]
}

export interface Question {
  id: string
  text: string
  options: string[]
  correct: number | string
  starterCode?: string
  expectedKeywords?: string[]
  explanation: string
  difficulty: 'easy' | 'medium' | 'hard'
  points: number
  tags: string[]
}

export interface RankedCandidate {
  candidateId: string
  fitScore: number
  rank: number
  reasoning: string
  strengths: string[]
  concerns: string[]
}

// Anthropic client
function getAnthropicClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured')
  }
  return new Anthropic({ apiKey })
}

// Google AI client
function getGoogleAIClient(): GoogleGenerativeAI {
  const apiKey = process.env.GOOGLE_AI_API_KEY
  if (!apiKey) {
    throw new Error('GOOGLE_AI_API_KEY is not configured')
  }
  return new GoogleGenerativeAI(apiKey)
}

export function hasConfiguredKey(
  keyName: 'ANTHROPIC_API_KEY' | 'GOOGLE_AI_API_KEY' | 'OPENAI_API_KEY'
): boolean {
  const val = process.env[keyName]
  return Boolean(val && !val.startsWith('your-') && val.trim().length > 10)
}

export interface GeneratedJobDescription {
  description: string
  skills: string[]
}

/**
 * Generate a job description and suggested skills using Gemini with deterministic fallback.
 */
export async function generateJobDescription(
  title: string,
  department: string,
  experience = '3+ years',
  existingSkills: string[] = []
): Promise<GeneratedJobDescription> {
  const fallbackSkills =
    existingSkills.length > 0
      ? existingSkills
      : department === 'Engineering'
        ? ['TypeScript', 'React', 'Node.js', 'REST APIs', 'Git']
        : department === 'Product'
          ? ['Product Strategy', 'Roadmapping', 'SQL', 'User Research', 'Agile']
          : department === 'Design'
            ? ['Figma', 'Design Systems', 'User Research', 'Prototyping']
            : department === 'Data'
              ? ['Python', 'SQL', 'Machine Learning', 'Data Modeling']
              : ['Communication', 'Problem Solving', 'Project Management', 'Analytics']

  const fallback: GeneratedJobDescription = {
    description: `We are looking for a ${title} to join our ${department || 'growing'} team (${experience} experience).\n\nKey Responsibilities:\n- Own end-to-end execution of core initiatives in ${department || 'your domain'} and collaborate closely with cross-functional partners.\n- Drive measurable improvements in quality, reliability, and delivery velocity.\n- Mentor teammates, document best practices, and contribute to roadmap planning.\n\nWhat We Are Looking For:\n- ${experience} of relevant hands-on experience.\n- Strong proficiency in ${fallbackSkills.join(', ')}.\n- Clear communication and ownership mindset.`,
    skills: fallbackSkills,
  }

  if (!hasConfiguredKey('GOOGLE_AI_API_KEY')) {
    return fallback
  }

  try {
    const genAI = getGoogleAIClient()
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })
    const prompt = `Write a concise, professional job description for a "${title}" role in the "${department}" department requiring "${experience}" experience.
Existing skills context: ${existingSkills.join(', ') || 'None specified'}.

Respond ONLY with valid JSON (no markdown):
{
  "description": "<3 short paragraphs or bulleted sections covering role overview, responsibilities, and qualifications>",
  "skills": [<5-7 relevant skill names>]
}`
    const result = await model.generateContent(prompt)
    const parsed = safeParseJSON<Partial<GeneratedJobDescription>>(result.response.text(), {})
    if (parsed.description && Array.isArray(parsed.skills) && parsed.skills.length > 0) {
      return {
        description: parsed.description,
        skills: parsed.skills.slice(0, 8),
      }
    }
    return fallback
  } catch {
    return fallback
  }
}

function safeParseJSON<T>(text: string, fallback: T): T {
  try {
    // Extract JSON from possible markdown code blocks
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    const jsonStr = jsonMatch ? jsonMatch[1] : text
    return JSON.parse(jsonStr.trim()) as T
  } catch {
    return fallback
  }
}

/**
 * Analyze a resume against a job description using Claude.
 */
export async function analyzeResume(
  resumeText: string,
  jobDescription: string
): Promise<ResumeAnalysisResult> {
  const client = getAnthropicClient()

  const prompt = `You are an expert recruiter and HR professional. Analyze the following resume against the job description and provide a structured evaluation.

JOB DESCRIPTION:
${jobDescription}

RESUME:
${resumeText}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{
  "score": <number 0-100 overall match score>,
  "fitScore": <number 0-100 cultural and skill fit>,
  "skills": [<list of relevant skills found in resume>],
  "strengths": [<3-5 key strengths relevant to the role>],
  "weaknesses": [<2-4 gaps or areas of concern>],
  "risks": [<potential red flags or risks>],
  "recommendation": "<one of: Strong Hire, Hire, Maybe, Pass>"
}`

  const message = await client.messages.create({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  })

  const content = message.content[0]
  const text = content.type === 'text' ? content.text : ''

  const fallback: ResumeAnalysisResult = {
    score: 50,
    fitScore: 50,
    skills: [],
    strengths: ['Unable to analyze'],
    weaknesses: [],
    risks: [],
    recommendation: 'Maybe',
  }

  return safeParseJSON<ResumeAnalysisResult>(text, fallback)
}

function clampScore(n: unknown, fallback = 50): number {
  return typeof n === 'number' && !Number.isNaN(n)
    ? Math.max(0, Math.min(100, Math.round(n)))
    : fallback
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'are', 'was',
  'were', 'have', 'has', 'had', 'from', 'they', 'their', 'about', 'what',
  'when', 'where', 'which', 'who', 'how', 'why', 'can', 'could', 'would',
  'should', 'into', 'out', 'all', 'just', 'like', 'very', 'more', 'some',
  'than', 'then', 'there', 'here', 'been', 'being', 'will', 'also', 'not',
  'but', 'because', 'yeah', 'yes', 'okay', 'well', 'umm', 'uhh', 'hmm',
  'basically', 'actually', 'literally', 'really', 'thing', 'things',
])

const NON_ANSWER_RE =
  /\b(i\s*don'?t\s*know|no\s*idea|not\s*sure|cannot\s*recall|skip|pass|idk|nothing|none|n\/a|nahi\s*pata|kuch\s*nahi)\b/i

const TOPIC_HINTS: Array<{ match: RegExp; hints: string[] }> = [
  {
    match: /problem|challenge|bug|difficult|issue/i,
    hints: ['problem', 'issue', 'bug', 'error', 'debug', 'fixed', 'solved', 'built', 'api', 'database', 'performance', 'solution', 'root', 'tested', 'resolved', 'crash', 'timeout'],
  },
  {
    match: /learn|skill|technolog|tool/i,
    hints: ['learn', 'docs', 'documentation', 'project', 'practice', 'build', 'course', 'tutorial', 'read', 'experiment', 'concept', 'understand', 'prototype', 'implement'],
  },
  {
    match: /collaborat|team|pressure|conflict|deadline/i,
    hints: ['team', 'colleague', 'deadline', 'pressure', 'communicat', 'feedback', 'priority', 'helped', 'review', 'shared', 'resolved', 'together', 'coordinate'],
  },
  {
    match: /yourself|background|experience/i,
    hints: ['experience', 'developer', 'engineer', 'project', 'built', 'worked', 'stack', 'frontend', 'backend', 'role', 'years', 'internship', 'skills'],
  },
  {
    match: /role|interest|company|why/i,
    hints: ['role', 'company', 'team', 'product', 'impact', 'grow', 'build', 'opportunity', 'skills', 'mission', 'contribute'],
  },
]

const EVIDENCE_TERMS = [
  'because', 'therefore', 'using', 'implemented', 'designed', 'reduced',
  'improved', 'optimized', 'tested', 'example', 'deployed', 'measured',
  'architecture', 'latency', 'throughput', 'schema', 'state', 'cache',
]

function tokenizeMeaningful(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !STOP_WORDS.has(w))
}

function scoreSingleAnswer(
  questionText: string,
  answerText: string,
  jobKeywords: Set<string>,
  jobSkills: string[]
): { score: number; matchedSkills: string[]; relevant: boolean } {
  const trimmed = answerText.trim()
  if (!trimmed) return { score: 0, matchedSkills: [], relevant: false }

  const tokens = tokenizeMeaningful(trimmed)
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length

  if (NON_ANSWER_RE.test(trimmed) && wordCount < 14) {
    return { score: 18, matchedSkills: [], relevant: false }
  }
  if (tokens.length < 3) {
    return { score: 24, matchedSkills: [], relevant: false }
  }

  const unique = new Set(tokens)
  const diversity = unique.size / tokens.length
  const lower = trimmed.toLowerCase()

  const questionTerms = new Set(tokenizeMeaningful(questionText))
  const hintTerms = TOPIC_HINTS.filter((h) => h.match.test(questionText)).flatMap((h) => h.hints)

  let topicHits = 0
  for (const w of unique) {
    if (questionTerms.has(w) || jobKeywords.has(w)) topicHits++
  }
  for (const hint of hintTerms) {
    if (lower.includes(hint)) topicHits++
  }

  const matchedSkills = jobSkills.filter((s) => s.trim() && lower.includes(s.toLowerCase()))
  const relevanceHits = topicHits + matchedSkills.length * 2

  let evidenceHits = 0
  for (const ev of EVIDENCE_TERMS) {
    if (lower.includes(ev)) evidenceHits++
  }
  if (/\d+/.test(lower)) evidenceHits++

  const substancePts = Math.min(28, Math.round((unique.size / 16) * 28))
  const relevancePts = Math.min(42, relevanceHits * 9)
  const depthPts = Math.min(25, evidenceHits * 7 + (unique.size >= 8 ? 5 : 0))

  let raw = substancePts + relevancePts + depthPts
  if (diversity < 0.45 && tokens.length >= 8) {
    raw = Math.round(raw * 0.6)
  }
  if (relevanceHits === 0) {
    raw = Math.min(42, raw)
  }

  return {
    score: Math.max(15, Math.min(94, raw)),
    matchedSkills,
    relevant: relevanceHits > 0,
  }
}

function buildFallbackInterviewEvaluation(
  questions: Array<{ id?: string; text: string; answer?: string }>,
  jobContext: { title?: string; description?: string; skills?: string[]; requirements?: string[] }
): InterviewAnalysisResult {
  const jobSkills = jobContext.skills ?? []
  const jobKeywords = new Set(
    tokenizeMeaningful(
      `${jobContext.title ?? ''} ${jobContext.description ?? ''} ${(jobContext.requirements ?? []).join(' ')}`
    )
  )

  const graded = questions.map((q) =>
    scoreSingleAnswer(q.text, q.answer ?? '', jobKeywords, jobSkills)
  )
  const questionScores = graded.map((g) => g.score)
  const answered = questions.filter((q) => (q.answer ?? '').trim().length > 0)
  const totalQ = Math.max(1, questions.length)
  const avgQScore =
    questionScores.length > 0
      ? questionScores.reduce((sum, n) => sum + n, 0) / questionScores.length
      : 0

  const relevantCount = graded.filter((g) => g.relevant).length
  const allMatchedSkills = Array.from(new Set(graded.flatMap((g) => g.matchedSkills)))

  const communication = clampScore(avgQScore * 0.85 + (answered.length / totalQ) * 15, 30)
  const skillFactor =
    jobSkills.length > 0 ? Math.min(18, Math.round((allMatchedSkills.length / jobSkills.length) * 18)) : 8
  const technical = clampScore(avgQScore * 0.82 + skillFactor, 25)
  const behavioral = clampScore(avgQScore * 0.85 + (relevantCount / totalQ) * 14, 30)
  const confidence = clampScore((communication + behavioral) / 2, 30)
  const overall = clampScore((communication + technical + behavioral + confidence) / 4, 28)

  const recommendation =
    overall >= 82 ? 'Strong Hire' : overall >= 68 ? 'Hire' : overall >= 48 ? 'Maybe' : 'Pass'

  const insights = [
    `Answered ${answered.length} of ${totalQ} interview questions (${relevantCount} relevant to prompts)`,
    allMatchedSkills.length > 0
      ? `Referenced role skills: ${allMatchedSkills.join(', ')}`
      : 'Limited job-specific technical terminology detected in responses',
  ]

  const strengths: string[] = []
  if (relevantCount >= Math.ceil(totalQ * 0.6)) {
    strengths.push('Addressed most interview prompts directly')
  }
  if (allMatchedSkills.length > 0) {
    strengths.push(`Demonstrated familiarity with ${allMatchedSkills.slice(0, 3).join(', ')}`)
  }
  if (strengths.length === 0) {
    strengths.push(`Completed ${answered.length} of ${totalQ} interview questions`)
  }

  const areasForImprovement: string[] = []
  if (answered.length < totalQ) {
    areasForImprovement.push('Complete all interview prompts with full responses')
  }
  if (relevantCount < totalQ) {
    areasForImprovement.push('Provide specific, relevant examples directly answering each question')
  }
  if (jobSkills.length > 0 && allMatchedSkills.length === 0) {
    areasForImprovement.push(`Demonstrate practical experience with ${jobSkills.slice(0, 3).join(', ')}`)
  }
  if (areasForImprovement.length === 0) {
    areasForImprovement.push('Probe system trade-offs in final round')
  }

  return {
    scores: { communication, technical, behavioral, confidence, overall },
    questionScores,
    insights,
    strengths,
    areasForImprovement,
    recommendation,
  }
}

/**
 * Analyze an interview transcript using the first configured LLM (Claude, Gemini, or OpenAI).
 */
export async function analyzeInterview(
  transcript: string,
  jobDescription: string
): Promise<InterviewAnalysisResult> {
  const prompt = `You are a strict, objective technical interviewer. Evaluate the candidate's actual answers in the interview transcript against the role description and each specific question asked.

Grading rules:
- Check accuracy, technical correctness, and whether the candidate directly answered each question.
- Do NOT reward word count or filler text. Off-topic, vague, incorrect, placeholder, or "I don't know" answers MUST receive low scores (0-45).
- Give 46-69 only for partial or generic answers, and 70-95 only for accurate, concrete, role-relevant responses.

JOB DESCRIPTION:
${jobDescription}

INTERVIEW TRANSCRIPT:
${transcript}

Respond ONLY with valid JSON (no markdown, no extra text):
{
  "scores": {
    "communication": <number 0-100>,
    "technical": <number 0-100>,
    "behavioral": <number 0-100>,
    "overall": <number 0-100>,
    "confidence": <number 0-100>
  },
  "questionScores": [<number 0-100 for each Q/A pair in order>],
  "insights": [<2-4 concise observations>],
  "strengths": [<2-4 demonstrated strengths or "Limited evidence">],
  "areasForImprovement": [<2-4 specific gaps>],
  "recommendation": "<one of: Strong Hire, Hire, Maybe, Pass>"
}`

  let rawText = ''

  if (hasConfiguredKey('ANTHROPIC_API_KEY')) {
    const client = getAnthropicClient()
    const message = await client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    })
    const content = message.content[0]
    rawText = content.type === 'text' ? content.text : ''
  } else if (hasConfiguredKey('GOOGLE_AI_API_KEY')) {
    const genAI = getGoogleAIClient()
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })
    const res = await model.generateContent(prompt)
    rawText = res.response.text()
  } else if (hasConfiguredKey('OPENAI_API_KEY')) {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      max_tokens: 1024,
    })
    rawText = completion.choices[0]?.message?.content ?? ''
  } else {
    throw new Error('No LLM API key configured for interview analysis')
  }

  const parsed = safeParseJSON<Partial<InterviewAnalysisResult>>(rawText, {})
  if (!parsed.scores || typeof parsed.scores.overall !== 'number') {
    throw new Error('Invalid LLM interview evaluation response')
  }

  return {
    scores: {
      communication: clampScore(parsed.scores.communication),
      technical: clampScore(parsed.scores.technical),
      behavioral: clampScore(parsed.scores.behavioral),
      confidence: clampScore(parsed.scores.confidence),
      overall: clampScore(parsed.scores.overall),
    },
    questionScores: Array.isArray(parsed.questionScores)
      ? parsed.questionScores.map((s) => clampScore(s))
      : undefined,
    insights: Array.isArray(parsed.insights) ? parsed.insights : ['Interview evaluated'],
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    areasForImprovement: Array.isArray(parsed.areasForImprovement)
      ? parsed.areasForImprovement
      : [],
    recommendation: parsed.recommendation || 'Maybe',
  }
}

/**
 * Evaluate interview questions using a configured LLM, falling back to strict relevance scoring.
 */
export async function evaluateInterviewAnswers(params: {
  candidateName?: string
  questions: Array<{ id?: string; text: string; answer?: string }>
  jobContext: { title?: string; description?: string; skills?: string[]; requirements?: string[] }
  existingNotes?: string
}): Promise<InterviewAnalysisResult> {
  const { candidateName, questions, jobContext, existingNotes } = params

  if (
    hasConfiguredKey('ANTHROPIC_API_KEY') ||
    hasConfiguredKey('GOOGLE_AI_API_KEY') ||
    hasConfiguredKey('OPENAI_API_KEY')
  ) {
    try {
      const qaLines = questions.map(
        (q, i) => `Q${i + 1}: ${q.text}\nA${i + 1}: ${q.answer?.trim() || '(No response)'}`
      )
      const transcript = [
        `Candidate: ${candidateName ?? 'Candidate'}`,
        `Role: ${jobContext.title ?? 'Open Role'}`,
        ...qaLines,
        existingNotes ? `Notes: ${existingNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
      const jobDesc = `${jobContext.title ?? ''}\n${jobContext.description ?? ''}\nSkills: ${(jobContext.skills ?? []).join(', ')}`
      return await analyzeInterview(transcript, jobDesc)
    } catch {
      // Fall through to strict heuristic evaluation on LLM failure
    }
  }

  return buildFallbackInterviewEvaluation(questions, jobContext)
}

const CODING_CHALLENGES: Array<Omit<Question, 'id'>> = [
  {
    text: 'Write a function `reverseWords(sentence)` that reverses the order of words in a trimmed string without using extra whitespace.',
    options: [],
    correct: 'split trim reverse join',
    starterCode: "function reverseWords(sentence) {\n  // Return words in reverse order\n  return ''\n}\n\nconsole.log(reverseWords('velocity hire ai'))",
    expectedKeywords: ['split', 'reverse', 'join', 'return'],
    explanation: 'Split the trimmed string on whitespace, reverse the array of words, and join them with single spaces.',
    difficulty: 'easy',
    points: 10,
    tags: ['JavaScript', 'Strings'],
  },
  {
    text: 'Implement `twoSum(nums, target)` that returns the indices `[i, j]` of two numbers in `nums` that add up to `target` in O(n) time.',
    options: [],
    correct: 'Map has set complement return',
    starterCode: 'function twoSum(nums, target) {\n  // Return [i, j] indices\n  return []\n}\n\nconsole.log(twoSum([2, 7, 11, 15], 9))',
    expectedKeywords: ['map', 'for', 'return', 'target'],
    explanation: 'Use a Map or object to store seen values and check whether `target - nums[i]` has already been visited.',
    difficulty: 'medium',
    points: 15,
    tags: ['Algorithms', 'HashMap'],
  },
  {
    text: 'Write a function `uniqueById(items)` that deduplicates an array of objects `{ id, ... }` while preserving original order.',
    options: [],
    correct: 'Set filter has add id',
    starterCode: 'function uniqueById(items) {\n  // Preserve first occurrence of each id\n  return []\n}\n\nconsole.log(uniqueById([{ id: 1 }, { id: 2 }, { id: 1 }]))',
    expectedKeywords: ['set', 'filter', 'return', 'id'],
    explanation: 'Track seen `id` values in a Set and filter items whose id has not been added yet.',
    difficulty: 'easy',
    points: 10,
    tags: ['Arrays', 'Data Structures'],
  },
  {
    text: 'Implement `isValidBrackets(str)` to verify whether brackets `()`, `{}`, and `[]` in a string are properly balanced and nested.',
    options: [],
    correct: 'stack push pop length return',
    starterCode: "function isValidBrackets(str) {\n  // Return true if brackets are balanced\n  return false\n}\n\nconsole.log(isValidBrackets('({[]})'))",
    expectedKeywords: ['push', 'pop', 'return', 'length'],
    explanation: 'Push opening brackets onto a stack and pop/match against a closing-to-opening map on closing brackets.',
    difficulty: 'medium',
    points: 15,
    tags: ['Stacks', 'Strings'],
  },
  {
    text: 'Write a `debounce(fn, delayMs)` helper that delays invoking `fn` until `delayMs` milliseconds have elapsed since the last call.',
    options: [],
    correct: 'setTimeout clearTimeout apply args',
    starterCode: 'function debounce(fn, delayMs) {\n  // Return debounced wrapper\n  return function (...args) {\n  }\n}',
    expectedKeywords: ['settimeout', 'cleartimeout', 'return', 'args'],
    explanation: 'Hold a timer ID via closure; clear the previous timer on each call and schedule `fn` via `setTimeout`.',
    difficulty: 'hard',
    points: 20,
    tags: ['Closures', 'Async'],
  },
]

export function buildFallbackAssessmentQuestions(
  jobTitle: string,
  skills: string[],
  count: number,
  type: 'mcq' | 'aptitude' | 'behavioral' | 'coding'
): Question[] {
  if (type === 'coding') {
    return Array.from({ length: Math.min(count, 10) }, (_, idx) => {
      const tpl = CODING_CHALLENGES[idx % CODING_CHALLENGES.length]
      return {
        ...tpl,
        id: uuidv4(),
        tags: skills.length > 0 ? Array.from(new Set([...tpl.tags, ...skills.slice(0, 2)])) : tpl.tags,
      }
    })
  }

  const skillLabel = skills[0] || jobTitle
  return Array.from({ length: count }, (_, idx) => ({
    id: uuidv4(),
    text: `(${skillLabel}) Question ${idx + 1}: Which practice best supports scalability and maintainability for a ${jobTitle}?`,
    options: [
      'Clear modular architecture with automated tests',
      'Skipping code reviews to move faster',
      'Hardcoding environment configuration values',
      'Ignoring error handling in production paths',
    ],
    correct: 0,
    explanation: 'Modular design, automated tests, and proper error handling keep systems reliable.',
    difficulty: (idx % 3 === 0 ? 'easy' : idx % 3 === 1 ? 'medium' : 'hard') as 'easy' | 'medium' | 'hard',
    points: 10,
    tags: skills.length > 0 ? skills.slice(0, 3) : [jobTitle],
  }))
}

export function gradeOpenAssessmentAnswer(
  question: {
    text: string
    correct: number | string
    starterCode?: string
    expectedKeywords?: string[]
    points: number
    tags?: string[]
  },
  rawAnswer: unknown,
  isCoding: boolean
): { earnedPoints: number; isCorrect: boolean } {
  const answer = typeof rawAnswer === 'string' ? rawAnswer.trim() : ''
  if (!answer || answer.length < 6) {
    return { earnedPoints: 0, isCorrect: false }
  }
  if (question.starterCode && answer === question.starterCode.trim()) {
    return { earnedPoints: 0, isCorrect: false }
  }

  const lower = answer.toLowerCase()
  const keywords = (question.expectedKeywords && question.expectedKeywords.length > 0
    ? question.expectedKeywords
    : tokenizeMeaningful(`${String(question.correct)} ${(question.tags ?? []).join(' ')}`)
  ).map((k) => k.toLowerCase())

  const uniqueKeys = Array.from(new Set(keywords.filter(Boolean)))
  const hits = uniqueKeys.filter((k) => lower.includes(k)).length
  const keywordRatio = uniqueKeys.length > 0 ? hits / Math.min(uniqueKeys.length, 4) : 0.5

  let structureScore = 0
  if (isCoding) {
    const hasFnOrLogic = /\b(function|return|const|let|for|while|if|map|filter|reduce|=>)\b/.test(answer)
    const openParens = (answer.match(/\(/g) ?? []).length
    const closeParens = (answer.match(/\)/g) ?? []).length
    const openBraces = (answer.match(/\{/g) ?? []).length
    const closeBraces = (answer.match(/\}/g) ?? []).length
    const balanced = openParens === closeParens && openBraces === closeBraces
    structureScore = (hasFnOrLogic ? 0.3 : 0) + (balanced && answer.length >= 25 ? 0.15 : 0)
  } else {
    const meaningfulCount = new Set(tokenizeMeaningful(answer)).size
    structureScore = meaningfulCount >= 6 ? 0.35 : meaningfulCount >= 3 ? 0.2 : 0
  }

  const ratio = Math.min(1, keywordRatio * 0.6 + structureScore)
  const earnedPoints = Math.round(ratio * question.points)
  return { earnedPoints, isCorrect: ratio >= 0.6 }
}

/**
 * Generate assessment questions using Google Gemini with deterministic coding/MCQ fallback.
 */
export async function generateQuestions(
  jobTitle: string,
  skills: string[],
  count = 10,
  type: 'mcq' | 'aptitude' | 'behavioral' | 'coding' = 'mcq'
): Promise<Question[]> {
  if (!hasConfiguredKey('GOOGLE_AI_API_KEY')) {
    return buildFallbackAssessmentQuestions(jobTitle, skills, count, type)
  }

  const genAI = getGoogleAIClient()
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

  const prompt =
    type === 'coding'
      ? `You are an expert technical recruiter creating practical coding challenges for a ${jobTitle} role.
Skills to assess: ${skills.join(', ') || 'JavaScript, Data Structures'}
Number of challenges: ${count}

Respond ONLY with a valid JSON array (no markdown):
[
  {
    "text": "<clear coding problem description with expected function signature>",
    "options": [],
    "correct": "<space-separated core solution concepts>",
    "starterCode": "<clean JavaScript starter function with a sample console.log>",
    "expectedKeywords": [<3-5 lowercase code tokens/concepts expected in solution>],
    "explanation": "<brief explanation of optimal approach>",
    "difficulty": "<easy|medium|hard>",
    "points": <10-20>,
    "tags": [<relevant skill tags>]
  }
]`
      : `You are an expert technical recruiter creating an assessment for a ${jobTitle} role.
Skills to assess: ${skills.join(', ')}
Assessment type: ${type}
Number of questions: ${count}

Generate ${count} ${type.toUpperCase()} questions. For MCQ questions, provide 4 options (A, B, C, D) with one correct answer.

Respond ONLY with valid JSON array in this exact format (no markdown, no extra text):
[
  {
    "text": "<question text>",
    "options": ["<option A>", "<option B>", "<option C>", "<option D>"],
    "correct": <index 0-3 of correct option>,
    "explanation": "<brief explanation of correct answer>",
    "difficulty": "<easy|medium|hard>",
    "points": <1-3 based on difficulty>,
    "tags": [<relevant skill tags>]
  }
]`

  try {
    const result = await model.generateContent(prompt)
    const parsed = safeParseJSON<Omit<Question, 'id'>[]>(result.response.text(), [])
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return buildFallbackAssessmentQuestions(jobTitle, skills, count, type)
    }
    return parsed.map((q) => ({ ...q, id: uuidv4() }))
  } catch {
    return buildFallbackAssessmentQuestions(jobTitle, skills, count, type)
  }
}

/**
 * Rank candidates by fit score using Claude.
 */
export async function rankCandidates(
  candidates: Array<{
    candidateId: string
    name: string
    resumeSummary: string
    scores?: {
      resume?: number
      assessment?: number
      interview?: number
    }
  }>,
  jobRequirements: string
): Promise<RankedCandidate[]> {
  if (candidates.length === 0) return []

  const client = getAnthropicClient()

  const candidateList = candidates
    .map(
      (c, i) =>
        `Candidate ${i + 1} (ID: ${c.candidateId}):
Name: ${c.name}
Resume Summary: ${c.resumeSummary}
Scores: Resume=${c.scores?.resume ?? 'N/A'}, Assessment=${c.scores?.assessment ?? 'N/A'}, Interview=${c.scores?.interview ?? 'N/A'}`
    )
    .join('\n\n')

  const prompt = `You are an expert recruiter tasked with ranking candidates for a position.

JOB REQUIREMENTS:
${jobRequirements}

CANDIDATES:
${candidateList}

Rank all candidates from best to worst fit. Respond ONLY with valid JSON array (no markdown, no extra text):
[
  {
    "candidateId": "<exact candidate ID>",
    "fitScore": <number 0-100>,
    "rank": <position starting from 1>,
    "reasoning": "<brief explanation for ranking>",
    "strengths": [<2-3 key strengths>],
    "concerns": [<1-2 concerns or gaps>]
  }
]`

  const message = await client.messages.create({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 2048,
    messages: [{ role: 'user', content: prompt }],
  })

  const content = message.content[0]
  const text = content.type === 'text' ? content.text : ''

  const fallback: RankedCandidate[] = candidates.map((c, i) => ({
    candidateId: c.candidateId,
    fitScore: 50,
    rank: i + 1,
    reasoning: 'Unable to rank at this time',
    strengths: [],
    concerns: [],
  }))

  const parsed = safeParseJSON<RankedCandidate[]>(text, fallback)
  return Array.isArray(parsed) ? parsed : fallback
}
