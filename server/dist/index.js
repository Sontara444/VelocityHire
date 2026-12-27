"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = require("dotenv");
(0, dotenv_1.config)({ path: '.env' });
const path_1 = __importDefault(require("path"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const database_1 = require("./config/database");
const errorHandler_1 = require("./middleware/errorHandler");
const auth_1 = __importDefault(require("./routes/auth"));
const jobs_1 = __importDefault(require("./routes/jobs"));
const candidates_1 = __importDefault(require("./routes/candidates"));
const applications_1 = __importDefault(require("./routes/applications"));
const assessments_1 = __importDefault(require("./routes/assessments"));
const interviews_1 = __importDefault(require("./routes/interviews"));
const analytics_1 = __importDefault(require("./routes/analytics"));
const uploads_1 = __importDefault(require("./routes/uploads"));
const notifications_1 = __importDefault(require("./routes/notifications"));
const organizations_1 = __importDefault(require("./routes/organizations"));
const public_1 = __importDefault(require("./routes/public"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';
// General API limiter: high enough for dashboard auto-refresh polling across tabs
const apiLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests, please try again later.',
    },
});
// Tighter limiter on credential mutation routes to prevent brute-force attempts
const authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many authentication attempts, please try again later.',
    },
});
// Middleware
app.use((0, helmet_1.default)({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use((0, cors_1.default)({
    origin: CLIENT_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express_1.default.static(path_1.default.resolve(process.cwd(), 'uploads')));
app.use((0, morgan_1.default)('dev'));
app.use('/api', apiLimiter);
// Health check
app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
    });
});
// API Routes
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth', auth_1.default);
app.use('/api/jobs', jobs_1.default);
app.use('/api/candidates', candidates_1.default);
app.use('/api/applications', applications_1.default);
app.use('/api/assessments', assessments_1.default);
app.use('/api/interviews', interviews_1.default);
app.use('/api/analytics', analytics_1.default);
app.use('/api/uploads', uploads_1.default);
app.use('/api/notifications', notifications_1.default);
app.use('/api/organization', organizations_1.default);
app.use('/api/public', public_1.default);
// 404 handler
app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found',
    });
});
// Error handler (must be last)
app.use((err, req, res, next) => {
    (0, errorHandler_1.errorHandler)(err, req, res, next);
});
// Start server
async function bootstrap() {
    try {
        await (0, database_1.connectDB)();
        app.listen(PORT, () => {
            console.log(`VelocityHire server running on port ${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`Health check: http://localhost:${PORT}/health`);
        });
    }
    catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}
bootstrap();
exports.default = app;
//# sourceMappingURL=index.js.map