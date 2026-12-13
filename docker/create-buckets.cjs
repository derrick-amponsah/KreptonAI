// Creates the S3 buckets the app expects in MinIO, if they are missing.
const { S3Client, CreateBucketCommand, HeadBucketCommand } = require("@aws-sdk/client-s3");

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || "us-east-1",
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
});

const buckets = [process.env.S3_BUCKET_PRIVATE, process.env.S3_BUCKET_RELEASES, process.env.S3_BUCKET_RELEASES_REPLICA].filter(Boolean);

(async () => {
  for (const Bucket of buckets) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket }));
      console.log(`bucket ${Bucket} exists`);
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket }));
      console.log(`bucket ${Bucket} created`);
    }
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
