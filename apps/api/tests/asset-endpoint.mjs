// CI only: exercise real SDK requests without credentials or a shared AWS bucket.
import { createServer } from "node:http";
const objects = new Map();
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const key = path.replace(/^\/seungjuh\//, "/");
  if (
    !/^\/synccanvas-local\/boards\/[\w-]+\/[\w-]{43}\.(png|jpeg|webp)(\.[0-9a-f]{64}\.enc)?$/.test(
      key,
    )
  )
    return res.writeHead(400).end();
  if (req.method === "PUT" && path !== key) {
    if (
      !key.endsWith(".enc") ||
      req.headers["content-type"] !== "application/octet-stream" ||
      req.headers["if-none-match"] !== "*"
    )
      return res.writeHead(400).end();
    if (objects.has(key))
      return res
        .writeHead(412, { "Content-Type": "application/xml" })
        .end("<Error><Code>PreconditionFailed</Code></Error>");
    const chunks = [];
    for await (const part of req) chunks.push(part);
    objects.set(key, Buffer.concat(chunks));
    return res.writeHead(200).end();
  }
  if (req.method === "GET" && path === key && objects.has(key))
    return res.writeHead(200).end(objects.get(key));
  res.writeHead(404).end();
}).listen(4199, "127.0.0.1", () => process.send?.("ready"));
