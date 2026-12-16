import { isTrial, redis, trialKey, saveTrial } from "./demo";
import { connectionOpened, saved, reconnected } from "./metrics";
import { migratePoints } from "./migrate-points";
import {
  Server,
  IncomingMessage,
  MessageType,
  type Document,
  type Connection,
} from "@hocuspocus/server";
import * as Y from "yjs";
import { db, credential, isDemo, permission } from "./access";

export const restoring = new Map<string, Promise<void>>();
export function room(id: string, generation: number) {
  return generation ? id + "~" + generation : id;
}
function address(name: string) {
  const [id, suffix] = name.split("~");
  const generation = Number(suffix ?? 0);
  if (
    !id ||
    !Number.isSafeInteger(generation) ||
    generation < 0 ||
    room(id, generation) !== name
  )
    throw Error("Invalid room");
  return { id, generation };
}
async function authorize(hash: string, name: string) {
  const { id, generation } = address(name);
  // A cursor or heartbeat during restore must not masquerade as a revocation.
  // Wait for commit/rollback, then re-check the generation before applying anything.
  while (true) {
    const barrier = restoring.get(name);
    if (barrier) await barrier;
    const role = await permission(hash, id, generation);
    if (!restoring.has(name)) return role;
  }
}
async function check(connection: Connection) {
  const { hash, role } = connection.context;
  if (isDemo(connection.document.name)) return true;
  if (isTrial(connection.document.name)) {
    if (Date.now() < connection.context.expiresAt) return true;
    connection.readOnly = true;
    connection.sendStateless("demo-expired");
    connection.close({ code: 4403, reason: "Demo expired" });
    return false;
  }
  try {
    if ((await authorize(hash, connection.document.name)) === role) return true;
  } catch {
    /* No access while the session or grant cannot be verified. */
  }
  connection.readOnly = true;
  connection.sendStateless("access-changed");
  connection.close({ code: 4403, reason: "Access changed" });
  return false;
}
// A state vector alone cannot distinguish a deletion from its previous state.
const receipts = new WeakMap<Document, string>();
function receipt(document: Document) {
  return (
    "saved:" +
    Buffer.from(Y.encodeSnapshot(Y.snapshot(document))).toString("base64")
  );
}
async function persist(document: Document) {
  const start = performance.now();
  const { id, generation } = address(document.name),
    state = Buffer.from(Y.encodeStateAsUpdate(document)),
    ack = receipt(document);
  try {
    if (isTrial(id)) {
      if (!(await saveTrial(id, state))) throw Error("Expired demo");
    } else if (isDemo(id))
      await db.board.upsert({
        where: { id },
        create: { id, state },
        update: { state },
      });
    else if (
      !(
        await db.board.updateMany({
          where: { id, generation },
          data: { state },
        })
      ).count
    )
      return;
    saved(start, true);
    receipts.set(document, ack);
    document.broadcastStateless(ack);
  } catch (error) {
    saved(start, false);
    console.error(
      "Board persistence failed",
      error instanceof Error ? error.name : "unknown",
    );
    receipts.set(document, "save-failed");
    document.broadcastStateless("save-failed");
  }
}
export const server = new Server(
  {
    debounce: 450,
    maxDebounce: 2000,
    async onStateless({ document, connection, payload }) {
      if (payload === "reconnected" && !connection.context.countedReconnect) {
        connection.context.countedReconnect = true;
        reconnected();
      }
      if (payload === "save-status")
        connection.sendStateless(receipts.get(document) ?? "pending");
      if (
        payload === "retry-save" &&
        !connection.readOnly &&
        receipts.get(document) === "save-failed"
      ) {
        await document.saveMutex.runExclusive(async () => {
          if (receipts.get(document) === "save-failed") await persist(document);
        });
      }
    },
    address: process.env.BIND_ADDRESS || "127.0.0.1",
    port: 4101,
    async onAuthenticate({ documentName, token, connectionConfig }) {
      if (isDemo(documentName)) return {};
      if (isTrial(documentName)) {
        const now = Date.now(),
          remaining = await redis.pttl(trialKey(documentName));
        if (remaining <= 0 || !["trial-edit", "trial-view"].includes(token))
          throw Error("Demo unavailable");
        connectionConfig.readOnly = token === "trial-view";
        return { expiresAt: now + remaining };
      }
      const editing = token.startsWith("edit:");
      const hash = credential(editing ? token.slice(5) : token);
      try {
        const role = await authorize(hash, documentName);
        if (editing && role === "VIEWER") throw Error("Read only");
        connectionConfig.readOnly = role === "VIEWER";
        return { hash, role };
      } catch {
        throw new Error("Access denied");
      }
    },
    async connected({ connection }) {
      if (await check(connection)) connectionOpened();
    },
    async beforeHandleMessage({ connection, update }) {
      const message = new IncomingMessage(update);
      message.readVarString();
      // Only the server can broadcast persistence receipts and access changes.
      if (message.readVarUint() === MessageType.BroadcastStateless)
        throw new Error("Server-only message");

      if (!(await check(connection))) throw new Error("Access denied");
    },
    async onLoadDocument({ documentName, document }) {
      const { id, generation } = address(documentName);
      if (isTrial(documentName)) {
        const state = await redis.getBuffer(trialKey(id));
        if (!state) throw Error("Demo expired");
        Y.applyUpdate(document, state);
        receipts.set(document, receipt(document));
        return;
      }
      const board = await db.board.findUnique({ where: { id, generation } });
      if (!board && !isDemo(id)) throw Error("Old room");
      if (board) Y.applyUpdate(document, board.state);
      if (board && migratePoints(document))
        await db.board.updateMany({
          where: { id, generation },
          data: { state: Buffer.from(Y.encodeStateAsUpdate(document)) },
        });
      if (board) receipts.set(document, receipt(document));
    },
    async onStoreDocument({ document }) {
      await persist(document);
    },
  },
  { maxPayload: 8 * 1024 * 1024 },
);
export async function recheck(boardId?: string) {
  const tasks: Promise<boolean>[] = [];
  for (const [id, doc] of server.hocuspocus.documents) {
    if (
      isDemo(id) ||
      restoring.has(id) ||
      (boardId && boardId !== address(id).id)
    )
      continue;
    const missing =
      isTrial(id) && !(await redis.exists(trialKey(id)).catch(() => 0));
    for (const connection of doc.getConnections()) {
      if (missing) connection.context.expiresAt = 0;
      tasks.push(check(connection));
    }
  }
  await Promise.all(tasks);
}
export async function setup() {
  await server.listen();
  // Idle viewers send no messages, but their access must expire as well.
  setInterval(() => void recheck().catch(console.error), 1000).unref();
}
