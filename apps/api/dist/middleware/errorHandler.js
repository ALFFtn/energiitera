"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFound = exports.errorHandler = exports.AppError = void 0;
class AppError extends Error {
    statusCode;
    isOperational;
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}
exports.AppError = AppError;
const errorHandler = (err, _req, res, _next) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
        });
    }
    // Error dari body-parser (express.json/raw): mis. file terlalu besar (413)
    // atau JSON rusak (400). Teruskan status 4xx-nya, jangan jadikan 500.
    const parserErr = err;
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
exports.errorHandler = errorHandler;
const notFound = (_req, res) => {
    res.status(404).json({
        success: false,
        error: 'Resource not found',
    });
};
exports.notFound = notFound;
//# sourceMappingURL=errorHandler.js.map