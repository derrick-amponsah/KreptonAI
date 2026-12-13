import { z } from "zod";

// Fails fast at start-up if configuration is missing (ARC-07).
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  SESSION_SECRET: z.string().min(32),
  PREVIEW_TOKEN_SECRET: z.string().min(32),
  FILE_URL_SECRET: z.string().min(32),
  WEB_PUBLIC_URL: z.string().default("http://localhost:3000"),
  API_PUBLIC_URL: z.string().default("http://localhost:4000"),
  HOSTED_DOMAIN: z.string().default("krepton.site"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("af-south-1"),
  S3_BUCKET_PRIVATE: z.string().default("krepton-private"),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
});

export const env = schema.parse(process.env);
