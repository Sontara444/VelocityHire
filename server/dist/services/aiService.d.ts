export interface ResumeAnalysisResult {
    score: number;
    skills: string[];
    strengths: string[];
    weaknesses: string[];
    recommendation: string;
    fitScore: number;
    risks: string[];
}
export interface InterviewScores {
    communication: number;
    technical: number;
    behavioral: number;
    overall: number;
    confidence: number;
}
export interface InterviewAnalysisResult {
    scores: InterviewScores;
    questionScores?: number[];
    insights: string[];
    recommendation: string;
    strengths: string[];
    areasForImprovement: string[];
}
export interface Question {
    id: string;
    text: string;
    options: string[];
    correct: number | string;
    starterCode?: string;
    expectedKeywords?: string[];
    explanation: string;
    difficulty: 'easy' | 'medium' | 'hard';
    points: number;
    tags: string[];
}
export interface RankedCandidate {
    candidateId: string;
    fitScore: number;
    rank: number;
    reasoning: string;
    strengths: string[];
    concerns: string[];
}
export declare function hasConfiguredKey(keyName: 'ANTHROPIC_API_KEY' | 'GOOGLE_AI_API_KEY' | 'OPENAI_API_KEY'): boolean;
export interface GeneratedJobDescription {
    description: string;
    skills: string[];
}
/**
 * Generate a job description and suggested skills using Gemini with deterministic fallback.
 */
export declare function generateJobDescription(title: string, department: string, experience?: string, existingSkills?: string[]): Promise<GeneratedJobDescription>;
/**
 * Analyze a resume against a job description using Claude.
 */
export declare function analyzeResume(resumeText: string, jobDescription: string): Promise<ResumeAnalysisResult>;
/**
 * Analyze an interview transcript using the first configured LLM (Claude, Gemini, or OpenAI).
 */
export declare function analyzeInterview(transcript: string, jobDescription: string): Promise<InterviewAnalysisResult>;
/**
 * Evaluate interview questions using a configured LLM, falling back to strict relevance scoring.
 */
export declare function evaluateInterviewAnswers(params: {
    candidateName?: string;
    questions: Array<{
        id?: string;
        text: string;
        answer?: string;
    }>;
    jobContext: {
        title?: string;
        description?: string;
        skills?: string[];
        requirements?: string[];
    };
    existingNotes?: string;
}): Promise<InterviewAnalysisResult>;
export declare function buildFallbackAssessmentQuestions(jobTitle: string, skills: string[], count: number, type: 'mcq' | 'aptitude' | 'behavioral' | 'coding'): Question[];
export declare function gradeOpenAssessmentAnswer(question: {
    text: string;
    correct: number | string;
    starterCode?: string;
    expectedKeywords?: string[];
    points: number;
    tags?: string[];
}, rawAnswer: unknown, isCoding: boolean): {
    earnedPoints: number;
    isCorrect: boolean;
};
/**
 * Generate assessment questions using Google Gemini with deterministic coding/MCQ fallback.
 */
export declare function generateQuestions(jobTitle: string, skills: string[], count?: number, type?: 'mcq' | 'aptitude' | 'behavioral' | 'coding'): Promise<Question[]>;
/**
 * Rank candidates by fit score using Claude.
 */
export declare function rankCandidates(candidates: Array<{
    candidateId: string;
    name: string;
    resumeSummary: string;
    scores?: {
        resume?: number;
        assessment?: number;
        interview?: number;
    };
}>, jobRequirements: string): Promise<RankedCandidate[]>;
//# sourceMappingURL=aiService.d.ts.map