import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import type { Response } from "express";
import { DomainError } from "@krepton/shared";

/** Turns domain errors into JSON; hides internal errors behind a generic message. */
@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (err instanceof DomainError) return res.status(err.status).json({ code: err.code, message: err.message });
    if (err instanceof HttpException) return res.status(err.getStatus()).json({ code: "http", message: err.message });
    console.error(err);
    return res.status(500).json({ code: "internal", message: "Something went wrong on our side. Try again." });
  }
}
