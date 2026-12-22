"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConfiguredKey = hasConfiguredKey;
exports.generateJobDescription = generateJobDescription;
exports.analyzeResume = analyzeResume;
exports.analyzeInterview = analyzeInterview;
exports.generateQuestions = generateQuestions;
exports.rankCandidates = rankCandidates;
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const generative_ai_1 = require("@google/generative-ai");
const uuid_1 = require("uuid");
// Anthropic client
function getAnthropicClient() {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        throw new Error('ANTHROPIC_API_KEY is not configured');
    }
    return new sdk_1.default({ apiKey });
}
// Google AI client
function getGoogleAIClient() {
    const apiKey = process.env.GOOGLE_AI_API_KEY;
    if (!apiKey) {
        throw new Error('GOOGLE_AI_API_KEY is not configured');
    }
    return new generative_ai_1.GoogleGenerativeAI(apiKey);
}
function hasConfiguredKey(keyName) {
    const val = process.env[keyName];
    return Boolean(val && !val.startsWith('your-') && val.trim().length > 10);
}
/**
 * Generate a job description and suggested skills using Gemini with deterministic fallback.
 */
async function generateJobDescription(title, department, experience = '3+ years', existingSkills = []) {
    const fallbackSkills = existingSkills.length > 0
        ? existingSkills
        : department === 'Engineering'
            ? ['TypeScript', 'React', 'Node.js', 'REST APIs', 'Git']
            : department === 'Product'
                ? ['Product Strategy', 'Roadmapping', 'SQL', 'User Research', 'Agile']
                : department === 'Design'
                    ? ['Figma', 'Design Systems', 'User Research', 'Prototyping']
                    : department === 'Data'
                        ? ['Python', 'SQL', 'Machine Learning', 'Data Modeling']
                        : ['Communication', 'Problem Solving', 'Project Management', 'Analytics'];
    const fallback = {
        description: `We are looking for a ${title} to join our ${department || 'growing'} team (${experience} experience).\n\nKey Responsibilities:\n- Own end-to-end execution of core initiatives in ${department || 'your domain'} and collaborate closely with cross-functional partners.\n- Drive measurable improvements in quality, reliability, and delivery velocity.\n- Mentor teammates, document best practices, and contribute to roadmap planning.\n\nWhat We Are Looking For:\n- ${experience} of relevant hands-on experience.\n- Strong proficiency in ${fallbackSkills.join(', ')}.\n- Clear communication and ownership mindset.`,
        skills: fallbackSkills,
    };
    if (!hasConfiguredKey('GOOGLE_AI_API_KEY')) {
        return fallback;
    }
    try {
        const genAI = getGoogleAIClient();
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const prompt = `Write a concise, professional job description for a "${title}" role in the "${department}" department requiring "${experience}" experience.
Existing skills context: ${existingSkills.join(', ') || 'None specified'}.

Respond ONLY with valid JSON (no markdown):
{
  "description": "<3 short paragraphs or bulleted sections covering role overview, responsibilities, and qualifications>",
  "skills": [<5-7 relevant skill names>]
}`;
        const result = await model.generateContent(prompt);
        const parsed = safeParseJSON(result.response.text(), {});
        if (parsed.description && Array.isArray(parsed.skills) && parsed.skills.length > 0) {
            return {
                description: parsed.description,
                skills: parsed.skills.slice(0, 8),
            };
        }
        return fallback;
    }
    catch {
        return fallback;
    }
}
function safeParseJSON(text, fallback) {
    try {
        // Extract JSON from possible markdown code blocks
        const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : text;
        return JSON.parse(jsonStr.trim());
    }
    catch {
        return fallback;
    }
}
/**
 * Analyze a resume against a job description using Claude.
 */
async function analyzeResume(resumeText, jobDescription) {
    const client = getAnthropicClient();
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
}`;
    const message = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
    });
    const content = message.content[0];
    const text = content.type === 'text' ? content.text : '';
    const fallback = {
        score: 50,
        fitScore: 50,
        skills: [],
        strengths: ['Unable to analyze'],
        weaknesses: [],
        risks: [],
        recommendation: 'Maybe',
    };
    return safeParseJSON(text, fallback);
}
/**
 * Analyze an interview transcript using Claude.
 */
async function analyzeInterview(transcript, jobDescription) {
    const client = getAnthropicClient();
    const prompt = `You are an expert interviewer and talent assessment specialist. Analyze the following interview transcript for a candidate applying for the described role.

JOB DESCRIPTION:
${jobDescription}

INTERVIEW TRANSCRIPT:
${transcript}

Evaluate the candidate and respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{
  "scores": {
    "communication": <number 0-100>,
    "technical": <number 0-100>,
    "behavioral": <number 0-100>,
    "overall": <number 0-100>,
    "confidence": <number 0-100>
  },
  "insights": [<3-5 key observations about the candidate>],
  "strengths": [<3-5 demonstrated strengths>],
  "areasForImprovement": [<2-4 areas needing improvement>],
  "recommendation": "<one of: Strong Hire, Hire, Maybe, Pass>"
}`;
    const message = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
    });
    const content = message.content[0];
    const text = content.type === 'text' ? content.text : '';
    const fallback = {
        scores: {
            communication: 50,
            technical: 50,
            behavioral: 50,
            overall: 50,
            confidence: 50,
        },
        insights: ['Unable to analyze transcript'],
        strengths: [],
        areasForImprovement: [],
        recommendation: 'Maybe',
    };
    return safeParseJSON(text, fallback);
}
/**
 * Generate assessment questions using Google Gemini.
 */
async function generateQuestions(jobTitle, skills, count = 10, type = 'mcq') {
    const genAI = getGoogleAIClient();
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const prompt = `You are an expert technical recruiter creating an assessment for a ${jobTitle} role.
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
]`;
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const fallbackQuestions = [
        {
            id: (0, uuid_1.v4)(),
            text: `What is a key skill for a ${jobTitle}?`,
            options: ['Communication', 'Problem Solving', 'Technical Knowledge', 'All of the above'],
            correct: 3,
            explanation: 'All these skills are essential for this role.',
            difficulty: 'easy',
            points: 1,
            tags: skills.slice(0, 2),
        },
    ];
    const parsed = safeParseJSON(text, []);
    if (!Array.isArray(parsed) || parsed.length === 0) {
        return fallbackQuestions;
    }
    return parsed.map((q) => ({
        ...q,
        id: (0, uuid_1.v4)(),
    }));
}
/**
 * Rank candidates by fit score using Claude.
 */
async function rankCandidates(candidates, jobRequirements) {
    if (candidates.length === 0)
        return [];
    const client = getAnthropicClient();
    const candidateList = candidates
        .map((c, i) => `Candidate ${i + 1} (ID: ${c.candidateId}):
Name: ${c.name}
Resume Summary: ${c.resumeSummary}
Scores: Resume=${c.scores?.resume ?? 'N/A'}, Assessment=${c.scores?.assessment ?? 'N/A'}, Interview=${c.scores?.interview ?? 'N/A'}`)
        .join('\n\n');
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
]`;
    const message = await client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        messages: [{ role: 'user', content: prompt }],
    });
    const content = message.content[0];
    const text = content.type === 'text' ? content.text : '';
    const fallback = candidates.map((c, i) => ({
        candidateId: c.candidateId,
        fitScore: 50,
        rank: i + 1,
        reasoning: 'Unable to rank at this time',
        strengths: [],
        concerns: [],
    }));
    const parsed = safeParseJSON(text, fallback);
    return Array.isArray(parsed) ? parsed : fallback;
}
//# sourceMappingURL=aiService.js.map