import { Request, Response, NextFunction, RequestHandler } from 'express';
export declare class CustomError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number);
}
type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<void | Response>;
export declare const asyncWrapper: (fn: AsyncRouteHandler) => RequestHandler;
export declare const errorHandler: (err: Error | CustomError, _req: Request, res: Response, _next: NextFunction) => void;
export {};
//# sourceMappingURL=errorHandler.d.ts.map