"use strict";
/**
 * Seed script — clears all collections and inserts fresh demo data.
 * Run: npx ts-node src/seed.ts
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
// ─── Models ────────────────────────────────────────────────────────────────────
const Organization_1 = require("./models/Organization");
const User_1 = require("./models/User");
const Job_1 = require("./models/Job");
const Application_1 = require("./models/Application");
const Assessment_1 = require("./models/Assessment");
const Interview_1 = require("./models/Interview");
// ─── Connect ───────────────────────────────────────────────────────────────────
async function connect() {
    const uri = process.env.MONGODB_URI;
    await mongoose_1.default.connect(uri);
    console.log('✓ Connected to MongoDB');
}
// ─── Wipe ──────────────────────────────────────────────────────────────────────
async function wipe() {
    await Promise.all([
        Organization_1.Organization.deleteMany({}),
        User_1.User.deleteMany({}),
        Job_1.Job.deleteMany({}),
        Application_1.Application.deleteMany({}),
        Assessment_1.Assessment.deleteMany({}),
        Interview_1.Interview.deleteMany({}),
    ]);
    console.log('✓ All collections cleared');
}
// ─── Helpers ───────────────────────────────────────────────────────────────────
function oid() { return new mongoose_1.default.Types.ObjectId(); }
function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d;
}
function daysFromNow(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
}
async function hashPw(pw) {
    return bcryptjs_1.default.hash(pw, 10);
}
// ─── Seed ──────────────────────────────────────────────────────────────────────
async function seed() {
    // ── 1. Organization ──────────────────────────────────────────────────────────
    const org = await Organization_1.Organization.create({
        name: 'Nexus Technologies',
        domain: 'nexustech.io',
        plan: 'growth',
        settings: {
            aiEnabled: true,
            assessmentsEnabled: true,
            videoInterviewEnabled: true,
            maxJobs: 50,
            maxCandidatesPerMonth: 500,
        },
        recruiterCount: 2,
        jobCount: 5,
        subscription: { status: 'active', currentPeriodEnd: daysFromNow(30) },
    });
    console.log('✓ Organization created:', org.name);
    // ── 2. Users ─────────────────────────────────────────────────────────────────
    // User.create() triggers the pre-save hook (which hashes) — pass PLAIN passwords
    // User.insertMany() bypasses hooks — pass PRE-HASHED passwords
    const candidatePw = await hashPw('candidate123');
    const recruiter = await User_1.User.create({
        name: 'Sarah Mitchell',
        email: 'recruiter@nexustech.io',
        password: 'recruiter123', // plain — hook will hash
        role: 'recruiter',
        organizationId: org._id,
        isActive: true,
        lastLogin: daysAgo(0),
    });
    const recruiter2 = await User_1.User.create({
        name: 'James Carter',
        email: 'james@nexustech.io',
        password: 'recruiter123', // plain — hook will hash
        role: 'recruiter',
        organizationId: org._id,
        isActive: true,
        lastLogin: daysAgo(2),
    });
    // insertMany skips hooks → supply pre-hashed passwords
    const candidates = await User_1.User.insertMany([
        { name: 'Arjun Sharma', email: 'arjun@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Priya Patel', email: 'priya@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Daniel Kim', email: 'daniel@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Sofia Rossi', email: 'sofia@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Marcus Johnson', email: 'marcus@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Aisha Rahman', email: 'aisha@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Lucas Fernandez', email: 'lucas@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Emma Thompson', email: 'emma@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Rahul Gupta', email: 'rahul@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        { name: 'Mei Lin', email: 'mei@gmail.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
        // Demo candidate you can log in as
        { name: 'Alex Jordan', email: 'candidate@demo.com', password: candidatePw, role: 'candidate', organizationId: org._id, isActive: true },
    ]);
    console.log(`✓ ${candidates.length + 2} users created`);
    const [arjun, priya, daniel, sofia, marcus, aisha, lucas, emma, rahul, mei, alexJordan] = candidates;
    // ── 3. Jobs ──────────────────────────────────────────────────────────────────
    const jobs = await Job_1.Job.insertMany([
        {
            title: 'Senior Frontend Engineer',
            description: 'Build scalable React applications with a focus on performance and UX. You will work alongside a world-class engineering team to ship product features that impact millions of users.',
            requirements: ['5+ years React', 'TypeScript', 'GraphQL', 'Testing (Jest/Cypress)', 'CI/CD'],
            department: 'Engineering',
            location: 'San Francisco, CA',
            type: 'full-time',
            salary: { min: 140000, max: 200000, currency: 'USD' },
            status: 'active',
            organizationId: org._id,
            recruiterId: recruiter._id,
            applicantCount: 7,
            screenedCount: 4,
            shortlistedCount: 2,
            skills: ['React', 'TypeScript', 'GraphQL', 'Node.js', 'AWS'],
            aiConfig: { minScore: 70, autoScreen: true, autoAssessment: true },
        },
        {
            title: 'Product Manager',
            description: 'Define product vision and roadmap for our core SaaS platform. Work closely with engineering, design, and business stakeholders to deliver impactful features.',
            requirements: ['3+ years PM experience', 'Agile/Scrum', 'Data-driven decision making', 'Stakeholder management'],
            department: 'Product',
            location: 'Remote',
            type: 'remote',
            salary: { min: 120000, max: 160000, currency: 'USD' },
            status: 'active',
            organizationId: org._id,
            recruiterId: recruiter._id,
            applicantCount: 5,
            screenedCount: 3,
            shortlistedCount: 1,
            skills: ['Product Strategy', 'Roadmapping', 'Jira', 'Figma', 'SQL'],
            aiConfig: { minScore: 65, autoScreen: true, autoAssessment: false },
        },
        {
            title: 'Machine Learning Engineer',
            description: 'Design and deploy ML pipelines that power our AI hiring features. You will build recommendation systems, ranking models, and NLP tools at scale.',
            requirements: ['Python', 'PyTorch / TensorFlow', 'MLOps (MLflow / Kubeflow)', 'AWS SageMaker', 'SQL'],
            department: 'AI/ML',
            location: 'New York, NY',
            type: 'full-time',
            salary: { min: 160000, max: 220000, currency: 'USD' },
            status: 'active',
            organizationId: org._id,
            recruiterId: recruiter2._id,
            applicantCount: 4,
            screenedCount: 2,
            shortlistedCount: 1,
            skills: ['Python', 'PyTorch', 'MLOps', 'AWS', 'SQL'],
            aiConfig: { minScore: 75, autoScreen: true, autoAssessment: true },
        },
        {
            title: 'DevOps / Platform Engineer',
            description: 'Own our cloud infrastructure and developer experience. Drive reliability, cost efficiency, and deployment velocity across a growing microservices architecture.',
            requirements: ['Kubernetes', 'Terraform', 'AWS/GCP', 'CI/CD pipelines', 'Observability'],
            department: 'Infrastructure',
            location: 'Austin, TX',
            type: 'full-time',
            salary: { min: 130000, max: 185000, currency: 'USD' },
            status: 'active',
            organizationId: org._id,
            recruiterId: recruiter2._id,
            applicantCount: 3,
            screenedCount: 1,
            shortlistedCount: 0,
            skills: ['Kubernetes', 'Terraform', 'AWS', 'Docker', 'Prometheus'],
            aiConfig: { minScore: 70, autoScreen: false, autoAssessment: false },
        },
        {
            title: 'UX / Product Designer',
            description: 'Lead end-to-end design for new and existing product surfaces. Conduct user research, build wireframes, and ship pixel-perfect Figma designs.',
            requirements: ['5+ years product design', 'Figma', 'User research', 'Design systems', 'Prototyping'],
            department: 'Design',
            location: 'Remote',
            type: 'remote',
            salary: { min: 110000, max: 150000, currency: 'USD' },
            status: 'draft',
            organizationId: org._id,
            recruiterId: recruiter._id,
            applicantCount: 0,
            screenedCount: 0,
            shortlistedCount: 0,
            skills: ['Figma', 'UX Research', 'Prototyping', 'Design Systems'],
            aiConfig: { minScore: 60, autoScreen: false, autoAssessment: false },
        },
    ]);
    console.log(`✓ ${jobs.length} jobs created`);
    const [jobFE, jobPM, jobML, jobDevOps] = jobs;
    // ── 4. Assessments ────────────────────────────────────────────────────────────
    const feMcqQ = (i, text, options, correct) => ({
        id: `fe-q${i}`, text, options, correct, difficulty: 'medium', points: 10, tags: ['react', 'frontend'],
    });
    const assessmentFE = await Assessment_1.Assessment.create({
        title: 'React & TypeScript Skills Assessment',
        description: 'Evaluates core React knowledge, TypeScript proficiency, and frontend best practices.',
        type: 'mcq',
        jobId: jobFE._id,
        organizationId: org._id,
        timeLimit: 45,
        passingScore: 70,
        aiGenerated: false,
        isActive: true,
        questions: [
            feMcqQ(1, 'Which hook would you use to memoize an expensive computation?', ['useEffect', 'useMemo', 'useCallback', 'useRef'], 1),
            feMcqQ(2, 'What does the "key" prop help React do?', ['Apply CSS scoping', 'Efficiently reconcile list items', 'Enable lazy loading', 'Track component state'], 1),
            feMcqQ(3, 'In TypeScript, what does the "unknown" type enforce compared to "any"?', ['Nothing different', 'You must narrow it before using', 'It is assignable to all types', 'It disables type checking'], 1),
            feMcqQ(4, 'Which CSS-in-JS approach uses tagged template literals?', ['CSS Modules', 'Inline styles', 'Styled Components', 'Tailwind'], 2),
            feMcqQ(5, 'What is the purpose of React.memo?', ['Memoize a hook result', 'Prevent unnecessary component re-renders', 'Cache API responses', 'Lazy load a component'], 1),
        ],
        totalPoints: 50,
    });
    const assessmentML = await Assessment_1.Assessment.create({
        title: 'Machine Learning Fundamentals Test',
        description: 'Covers ML theory, Python data science stack, and practical MLOps knowledge.',
        type: 'aptitude',
        jobId: jobML._id,
        organizationId: org._id,
        timeLimit: 60,
        passingScore: 75,
        aiGenerated: false,
        isActive: true,
        questions: [
            { id: 'ml-q1', text: 'What is the bias-variance tradeoff?', options: [], correct: 'The tradeoff between model complexity and generalization', difficulty: 'medium', points: 10, tags: ['theory'] },
            { id: 'ml-q2', text: 'Which algorithm is best suited for high-dimensional sparse data?', options: ['KNN', 'Linear SVM', 'Decision Tree', 'CNN'], correct: 1, difficulty: 'hard', points: 15, tags: ['algorithms'] },
            { id: 'ml-q3', text: 'What does the F1-score measure?', options: [], correct: 'Harmonic mean of precision and recall', difficulty: 'easy', points: 5, tags: ['metrics'] },
        ],
        totalPoints: 30,
    });
    console.log('✓ Assessments created');
    // ── 5. Applications ────────────────────────────────────────────────────────────
    // Spread candidates across stages for rich dashboard data
    const mkApp = (cId, stage, scores, createdDaysAgo) => ({
        candidateId: cId,
        jobId: jobFE._id,
        organizationId: org._id,
        stage,
        scores,
        resumeUrl: 'https://example.com/resume.pdf',
        aiAnalysis: {
            recommendation: stage === 'rejected' ? 'Not a fit for this role.' : 'Strong candidate, recommend advancing.',
            strengths: ['Problem solving', 'Communication', 'Technical depth'],
            weaknesses: ['Limited TypeScript experience'],
            risks: [],
            fitScore: Math.floor(Math.random() * 30) + 65,
        },
        stageHistory: [{ stage: 'applied', changedAt: daysAgo(createdDaysAgo), changedBy: recruiter._id }],
        createdAt: daysAgo(createdDaysAgo),
        updatedAt: daysAgo(Math.max(0, createdDaysAgo - 2)),
    });
    const apps = await Application_1.Application.insertMany([
        // Frontend Engineer applications
        { ...mkApp(arjun._id, 'interview', { resume: 85, assessment: 88, overall: 87 }, 18), jobId: jobFE._id },
        { ...mkApp(priya._id, 'assessment', { resume: 79 }, 14), jobId: jobFE._id },
        { ...mkApp(daniel._id, 'screened', { resume: 72 }, 10), jobId: jobFE._id },
        { ...mkApp(sofia._id, 'shortlisted', { resume: 90, assessment: 92, interview: 88, overall: 90 }, 25), jobId: jobFE._id },
        { ...mkApp(marcus._id, 'hired', { resume: 88, assessment: 85, interview: 91, overall: 88 }, 30), jobId: jobFE._id },
        { ...mkApp(aisha._id, 'applied', {}, 3), jobId: jobFE._id },
        { ...mkApp(rahul._id, 'rejected', { resume: 48 }, 20), jobId: jobFE._id },
        // Product Manager applications
        { candidateId: lucas._id, jobId: jobPM._id, organizationId: org._id, stage: 'interview',
            scores: { resume: 82, assessment: 0, overall: 82 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(12), changedBy: recruiter._id }],
            createdAt: daysAgo(12), updatedAt: daysAgo(5) },
        { candidateId: emma._id, jobId: jobPM._id, organizationId: org._id, stage: 'screened',
            scores: { resume: 76 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(8), changedBy: recruiter._id }],
            createdAt: daysAgo(8), updatedAt: daysAgo(3) },
        { candidateId: mei._id, jobId: jobPM._id, organizationId: org._id, stage: 'shortlisted',
            scores: { resume: 91, overall: 91 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(20), changedBy: recruiter._id }],
            createdAt: daysAgo(20), updatedAt: daysAgo(6) },
        // ML Engineer applications
        { candidateId: daniel._id, jobId: jobML._id, organizationId: org._id, stage: 'assessment',
            scores: { resume: 83 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(7), changedBy: recruiter2._id }],
            createdAt: daysAgo(7), updatedAt: daysAgo(2) },
        { candidateId: arjun._id, jobId: jobML._id, organizationId: org._id, stage: 'screened',
            scores: { resume: 77 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(5), changedBy: recruiter2._id }],
            createdAt: daysAgo(5), updatedAt: daysAgo(1) },
        // DevOps applications
        { candidateId: rahul._id, jobId: jobDevOps._id, organizationId: org._id, stage: 'applied',
            scores: {}, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(2), changedBy: recruiter2._id }],
            createdAt: daysAgo(2), updatedAt: daysAgo(2) },
        // Demo candidate — has an assessment pending and an interview scheduled
        { candidateId: alexJordan._id, jobId: jobFE._id, organizationId: org._id, stage: 'assessment',
            scores: { resume: 81 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(6), changedBy: recruiter._id }],
            createdAt: daysAgo(6), updatedAt: daysAgo(1) },
        { candidateId: alexJordan._id, jobId: jobPM._id, organizationId: org._id, stage: 'interview',
            scores: { resume: 78, assessment: 80 }, resumeUrl: 'https://example.com/resume.pdf',
            stageHistory: [{ stage: 'applied', changedAt: daysAgo(15), changedBy: recruiter._id }],
            createdAt: daysAgo(15), updatedAt: daysAgo(3) },
    ]);
    console.log(`✓ ${apps.length} applications created`);
    // Find the apps we need for interviews
    const arjunFEApp = apps.find(a => String(a.candidateId) === String(arjun._id) && String(a.jobId) === String(jobFE._id));
    const sofiaFEApp = apps.find(a => String(a.candidateId) === String(sofia._id) && String(a.jobId) === String(jobFE._id));
    const lucasPMApp = apps.find(a => String(a.candidateId) === String(lucas._id) && String(a.jobId) === String(jobPM._id));
    const alexPMApp = apps.find(a => String(a.candidateId) === String(alexJordan._id) && String(a.jobId) === String(jobPM._id));
    // ── 6. Interviews ─────────────────────────────────────────────────────────────
    const interviewQs = [
        { id: 'q1', text: 'Tell me about yourself and your relevant experience.' },
        { id: 'q2', text: 'Describe a technically challenging project you led.' },
        { id: 'q3', text: 'How do you approach performance optimization?' },
        { id: 'q4', text: 'How do you handle disagreements within a team?' },
        { id: 'q5', text: 'What excites you about this role?' },
    ];
    await Interview_1.Interview.insertMany([
        // Completed — Sofia (shortlisted, has AI scores)
        {
            applicationId: sofiaFEApp._id,
            candidateId: sofia._id,
            jobId: jobFE._id,
            type: 'ai',
            status: 'completed',
            scheduledAt: daysAgo(10),
            startedAt: daysAgo(10),
            completedAt: daysAgo(10),
            duration: 42,
            questions: interviewQs,
            aiScores: { communication: 88, technical: 92, behavioral: 85, overall: 88, confidence: 84 },
            proctoringReport: {
                riskScore: 8, riskLevel: 'low', faceDetectionRate: 98,
                tabSwitches: 0, events: [], identityVerified: true,
            },
            feedback: 'Excellent candidate. Strong technical depth and clear communication. Recommend for senior role.',
        },
        // Completed — Marcus (hired, has AI scores)
        {
            applicationId: apps.find(a => String(a.candidateId) === String(marcus._id))._id,
            candidateId: marcus._id,
            jobId: jobFE._id,
            type: 'ai',
            status: 'completed',
            scheduledAt: daysAgo(22),
            startedAt: daysAgo(22),
            completedAt: daysAgo(22),
            duration: 38,
            questions: interviewQs,
            aiScores: { communication: 91, technical: 89, behavioral: 90, overall: 90, confidence: 92 },
            proctoringReport: {
                riskScore: 3, riskLevel: 'low', faceDetectionRate: 99,
                tabSwitches: 0, events: [], identityVerified: true,
            },
            feedback: 'Outstanding candidate across all dimensions. Offer extended.',
        },
        // Completed — Arjun (in interview stage, no AI scores yet — pending review)
        {
            applicationId: arjunFEApp._id,
            candidateId: arjun._id,
            jobId: jobFE._id,
            type: 'human',
            status: 'completed',
            scheduledAt: daysAgo(2),
            startedAt: daysAgo(2),
            completedAt: daysAgo(2),
            duration: 55,
            questions: interviewQs,
        },
        // Scheduled — Lucas PM (upcoming tomorrow)
        {
            applicationId: lucasPMApp._id,
            candidateId: lucas._id,
            jobId: jobPM._id,
            type: 'panel',
            status: 'scheduled',
            scheduledAt: daysFromNow(1),
            questions: interviewQs,
        },
        // Scheduled — Alex Jordan (upcoming today, 3 hours from now)
        {
            applicationId: alexPMApp._id,
            candidateId: alexJordan._id,
            jobId: jobPM._id,
            type: 'ai',
            status: 'scheduled',
            scheduledAt: (() => { const d = new Date(); d.setHours(d.getHours() + 3); return d; })(),
            questions: interviewQs,
        },
    ]);
    console.log('✓ Interviews created');
    // ── 7. Summary ────────────────────────────────────────────────────────────────
    console.log('\n─────────────────────────────────────────────');
    console.log('  SEED COMPLETE');
    console.log('─────────────────────────────────────────────');
    console.log('\n  RECRUITER LOGIN');
    console.log('  Email   : recruiter@nexustech.io');
    console.log('  Password: recruiter123');
    console.log('\n  CANDIDATE LOGIN (demo — has assessment + interview)');
    console.log('  Email   : candidate@demo.com');
    console.log('  Password: candidate123');
    console.log('\n  OTHER CANDIDATES (all password: candidate123)');
    candidates.slice(0, -1).forEach(c => console.log(`  ${c.email}`));
    console.log('\n  JOBS (5 total — 4 active, 1 draft)');
    jobs.forEach(j => console.log(`  [${j.status}] ${j.title} · ${j.department}`));
    console.log('─────────────────────────────────────────────\n');
}
// ─── Run ───────────────────────────────────────────────────────────────────────
async function main() {
    try {
        await connect();
        await wipe();
        await seed();
    }
    catch (err) {
        console.error('✗ Seed failed:', err);
        process.exit(1);
    }
    finally {
        await mongoose_1.default.disconnect();
        console.log('✓ Disconnected');
    }
}
main();
//# sourceMappingURL=seed.js.map