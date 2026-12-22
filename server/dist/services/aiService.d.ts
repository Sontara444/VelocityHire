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
    insights: string[];
    recommendation: string;
    strengths: string[];
    areasForImprovement: string[];
}
export interface Question {
    id: string;
    text: string;
    options: string[];
    correct: number;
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
export declare function hasConfiguredKey(keyName: 'ANTHROPIC_API_KEY' | 'GOOGLE_AI_API_KEY'): boolean;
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
 * Analyze an interview transcript using Claude.
 */
export declare function analyzeInterview(transcript: string, jobDescription: string): Promise<InterviewAnalysisResult>;
/**
 * Generate assessment questions using Google Gemini.
 */
export declare function generateQuestions(jobTitle: string, skills: string[], count?: number, type?: 'mcq' | 'aptitude' | 'behavioral'): Promise<Question[]>;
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