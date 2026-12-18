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
    // Database or cache unreachable, or a query timed out: say so plainly (503) instead of a vague 500.
    const name = (err as { name?: string })?.name ?? "";
    const code = (err as { code?: string })?.code ?? "";
    if (name === "PrismaClientInitializationError" || ["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"].includes(code) || /ECONNREFUSED|ETIMEDOUT/.test(String((err as Error)?.message ?? ""))) {
      return res.status(503).json({ code: "unavailable", message: "Krepton is starting up or busy. Wait a few seconds and try again." });
    }
    return res.status(500).json({ code: "internal", message: "Something went wrong on our side. Try again." });
  }
}
