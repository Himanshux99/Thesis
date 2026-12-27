import { createServer } from "node:http";

// Stands in for R2: stores what is PUT to a signed URL. Sets the env so no test can reach a real bucket.
export function fakeStorageEnv(port: number) {
  Object.assign(process.env, {
    R2_ENDPOINT: `http://localhost:${port}`,
    R2_BUCKET: "test",
    R2_ACCESS_KEY_ID: "test",
    R2_SECRET_ACCESS_KEY: "test",
  });
}

export function startFakeStorage(port: number) {
  const objects = new Map<string, { type: string; body: Buffer }>();
  const server = createServer(async (request, response) => {
    response.setHeader("access-control-allow-origin", "*");
    response.setHeader("access-control-allow-methods", "PUT, GET");
    response.setHeader("access-control-allow-headers", "content-type");
    const key = new URL(request.url!, "http://x").pathname;
    const found = objects.get(key);
    if (request.method === "PUT") {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      objects.set(key, { type: request.headers["content-type"]!, body: Buffer.concat(chunks) });
    } else if (request.method === "DELETE") objects.delete(key);
    else if (request.method !== "OPTIONS") {
      if (!found) response.statusCode = 404;
      else response.writeHead(200, { "content-type": found.type, "content-length": found.body.length });
    }
    response.end(request.method === "GET" ? found?.body : undefined);
  });
  return new Promise<{ objects: typeof objects; close: () => void }>((resolve) =>
    server.listen(port, () => resolve({ objects, close: () => server.close() })),
  );
}
