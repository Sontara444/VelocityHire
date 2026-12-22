"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
const mongoose_1 = __importDefault(require("mongoose"));
async function connectDB() {
    mongoose_1.default.connection.on('connected', () => {
        console.log('MongoDB connected');
    });
    mongoose_1.default.connection.on('error', (err) => {
        console.error('MongoDB error:', err);
    });
    mongoose_1.default.connection.on('disconnected', () => {
        console.log('MongoDB disconnected');
    });
    process.on('SIGINT', async () => {
        await mongoose_1.default.connection.close();
        process.exit(0);
    });
    await mongoose_1.default.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/velocityhire');
}
//# sourceMappingURL=database.js.map