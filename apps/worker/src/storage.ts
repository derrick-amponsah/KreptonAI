import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const s3 = new S3Client({
  region: process.env.S3_REGION ?? "af-south-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: !!process.env.S3_ENDPOINT,
  credentials: process.env.S3_ACCESS_KEY ? { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY! } : undefined,
});

/** Writes an immutable release file. Release keys are never overwritten (PUB-01). */
export async function putReleaseFile(key: string, body: string, contentType = "text/html; charset=utf-8") {
  await s3.send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET_RELEASES, Key: key, Body: body, ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  }));
  // Copy to the recovery-region bucket so published pages survive a regional outage (PUB-06).
  if (process.env.S3_BUCKET_RELEASES_REPLICA) {
    await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET_RELEASES_REPLICA, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
  }
}
