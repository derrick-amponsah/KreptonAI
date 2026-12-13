import { Injectable } from "@nestjs/common";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env";

const SIGNED_URL_SECONDS = 600; // about 10 minutes (design review 9.2)

/** Private object storage. Keys are always prefixed workspace/project/. */
@Injectable()
export class StorageService {
  private readonly s3 = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: !!env.S3_ENDPOINT,
    credentials: env.S3_ACCESS_KEY ? { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY! } : undefined,
  });

  key(workspaceId: string, projectId: string, fileName: string) {
    return `${workspaceId}/${projectId}/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  }

  uploadUrl(key: string, mimeType: string) {
    return getSignedUrl(this.s3, new PutObjectCommand({ Bucket: env.S3_BUCKET_PRIVATE, Key: key, ContentType: mimeType }), { expiresIn: SIGNED_URL_SECONDS });
  }

  downloadUrl(key: string) {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: env.S3_BUCKET_PRIVATE, Key: key }), { expiresIn: SIGNED_URL_SECONDS });
  }
}
