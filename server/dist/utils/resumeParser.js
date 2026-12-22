"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractResumeText = extractResumeText;
const path_1 = __importDefault(require("path"));
const pdf_parse_1 = __importDefault(require("pdf-parse"));
const MAX_EXTRACTED_CHARS = 15000;
function normalizeText(raw) {
    return raw
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_EXTRACTED_CHARS);
}
/**
 * Extract plain text from an uploaded PDF or TXT resume buffer.
 */
async function extractResumeText(buffer, mimetype, originalname) {
    const ext = path_1.default.extname(originalname).toLowerCase();
    if (mimetype === 'text/plain' || ext === '.txt' || ext === '.md') {
        return normalizeText(buffer.toString('utf8'));
    }
    if (mimetype === 'application/pdf' || ext === '.pdf') {
        try {
            const parsed = await (0, pdf_parse_1.default)(buffer);
            return normalizeText(parsed.text || '');
        }
        catch {
            return '';
        }
    }
    return '';
}
//# sourceMappingURL=resumeParser.js.map