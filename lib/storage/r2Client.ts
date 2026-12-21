import "server-only";

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac } from "node:crypto";

type PresignedUpload = {
  key: string;
  url: string;
  headers: { "Content-Type": string; "If-None-Match": "*" };
};

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("Cloudflare R2 is not configured.");
  }
  return { bucket, endpoint: `https://${accountId}.r2.cloudflarestorage.com`, accessKeyId, secretAccessKey };
}

let client: S3Client | undefined;

function getClient() {
  if (client) return client;
  const config = getR2Config();
  client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return client;
}

export async function createR2UploadUrl(key: string, contentLength: number): Promise<PresignedUpload> {
  const { bucket } = getR2Config();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: "image/webp",
    ContentLength: contentLength,
    IfNoneMatch: "*",
  });
  return {
    key,
    url: await getSignedUrl(getClient(), command, { expiresIn: 900 }),
    headers: { "Content-Type": "image/webp", "If-None-Match": "*" },
  };
}

export async function getR2ObjectStatus(key: string, expectedSize: number): Promise<"missing" | "matching" | "mismatch"> {
  const { bucket } = getR2Config();
  try {
    const result = await getClient().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return result.ContentType === "image/webp" && result.ContentLength === expectedSize ? "matching" : "mismatch";
  } catch (error) {
    if (error instanceof Error && (error.name === "NotFound" || error.name === "NoSuchKey" || error.name === "NotFoundException")) return "missing";
    throw error;
  }
}

export async function assertR2ObjectMatches(key: string, expectedSize: number): Promise<boolean> {
  return (await getR2ObjectStatus(key, expectedSize)) === "matching";
}

export function deriveR2OwnerKey(uniqueUserId: string): string {
  const secret = process.env.R2_KEY_PREFIX_SECRET;
  if (!secret) throw new Error("R2_KEY_PREFIX_SECRET is required to protect internal user identifiers.");
  return createHmac("sha256", secret).update(uniqueUserId).digest("hex");
}

export async function getR2Object(key: string) {
  const { bucket } = getR2Config();
  const result = await getClient().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (result.ContentType !== "image/webp" || !result.Body || (result.ContentLength ?? 0) > 102_400) {
    throw new Error("R2 returned an invalid thumbnail object.");
  }
  return {
    body: await result.Body.transformToByteArray(),
    contentLength: result.ContentLength ?? 0,
  };
}

export async function deleteR2ProjectObjects(uniqueUserId: string, projectId: string): Promise<void> {
  const { bucket } = getR2Config();
  const prefix = `projects/${deriveR2OwnerKey(uniqueUserId)}/${projectId}/`;
  let continuationToken: string | undefined;
  do {
    const page = await getClient().send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken,
    }));
    const objects = (page.Contents ?? []).flatMap((object) => object.Key ? [{ Key: object.Key }] : []);
    if (objects.length) {
      await getClient().send(new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: objects, Quiet: true },
      }));
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
}
