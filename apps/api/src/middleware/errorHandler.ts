import type { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
    statusCode: number;
    isOperational: boolean;

    constructor(message: string, statusCode: number) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;

        Error.captureStackTrace(this, this.constructor);
    }
}

export const errorHandler = (
    err: Error | AppError,
    _req: Request,
    res: Response,
    _next: NextFunction
) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
        });
    }

    // Error dari body-parser (express.json/raw): mis. file terlalu besar (413)
    // atau JSON rusak (400). Teruskan status 4xx-nya, jangan jadikan 500.
    const parserErr = err as Error & { status?: number; type?: string };
    if (parserErr.type && parserErr.status && parserErr.status >= 400 && parserErr.status < 500) {
        return res.status(parserErr.status).json({
            success: false,
            error: parserErr.status === 413 ? 'File terlalu besar' : 'Badan request tidak valid',
        });
    }

    // Log unexpected errors
    console.error('Unexpected error:', err);

    return res.status(500).json({
        success: false,
        error: 'Internal server error',
    });
};

export const notFound = (_req: Request, res: Response) => {
    res.status(404).json({
        success: false,
        error: 'Resource not found',
    });
};
