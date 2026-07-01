import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";

export const validate =
    (schema: ZodSchema) =>
        (req: Request, res: Response, next: NextFunction) => {
            const result = schema.safeParse(req.body);
            if (!result.success) {
                const issues = result.error.issues;
                // Surface the first specific issue as the message so clients can
                // tell the user *what* is wrong (e.g. the password requirements)
                // instead of a useless generic "Validation failed".
                return res.status(400).json({
                    message: issues[0]?.message || "Validation failed",
                    errors: issues,
                });
            }
            req.body = result.data; // validated + typed
            next();
        };
