import { PipeTransform } from "@nestjs/common";
import type { ZodSchema } from "zod";
import { DomainError } from "@krepton/shared";

/** Validates a request body against a zod schema and returns a readable message. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value);
    if (!r.success) {
      const first = r.error.issues[0];
      throw new DomainError("invalid", `${first.path.join(".") || "Input"}: ${first.message}`, 400);
    }
    return r.data;
  }
}
