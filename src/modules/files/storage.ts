import { AwsClient } from "aws4fetch";
import { HttpError } from "@/modules/auth/guard";

// Cloudflare R2 through its S3 API. The bucket stays private: everything goes through short-lived signed URLs.
function target(key: string) {
  const { R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ENDPOINT || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new HttpError(503, "File uploads are not set up yet");
  }
  const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  return { client, url: new URL(`${R2_ENDPOINT}/${R2_BUCKET}/${key}`) };
}

async function presign(key: string, init: RequestInit, query: Record<string, string> = {}) {
  const { client, url } = target(key);
  for (const [name, value] of Object.entries({ "X-Amz-Expires": "300", ...query })) url.searchParams.set(name, value);
  const signed = await client.sign(new Request(url, init), { aws: { signQuery: true, allHeaders: true } });
  return signed.url;
}

// Type and size are part of the signature, so storage refuses anything else.
export const uploadUrl = (key: string, type: string, size: number) =>
  presign(key, { method: "PUT", headers: { "content-type": type, "content-length": String(size) } });

export const downloadUrl = (key: string, name: string) =>
  presign(key, { method: "GET" }, { "response-content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });

// What actually arrived, or null if nothing did.
export async function stored(key: string) {
  const { client, url } = target(key);
  const response = await client.fetch(url.toString(), { method: "HEAD" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Storage HEAD failed: ${response.status}`);
  return { size: Number(response.headers.get("content-length")), type: response.headers.get("content-type") };
}

export async function remove(key: string) {
  const { client, url } = target(key);
  const response = await client.fetch(url.toString(), { method: "DELETE" });
  if (!response.ok && response.status !== 404) throw new Error(`Storage DELETE failed: ${response.status}`);
}
