import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

let client;
function getClient() {
  if (client) return client;
  if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) throw new Error('Private object storage is not configured');
  client = new S3Client({ region: env.S3_REGION, endpoint: env.S3_ENDPOINT || undefined, forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true', credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
  return client;
}

export async function uploadPrivateFile(key, body, contentType) {
  await getClient().send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
}
export async function getPrivateDownloadUrl(key, name, contentType) {
  return getSignedUrl(getClient(), new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, ResponseContentType: contentType }), { expiresIn: 120 });
}
export async function deletePrivateFile(key) {
  await getClient().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}
