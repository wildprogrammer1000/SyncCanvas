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

async function check(connection: Connection) {
  const { hash, role } = connection.context;
  if (isDemo(connection.document.name)) return true;
  try {
    if ((await permission(hash, connection.document.name)) === role)
      return true;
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
  const id = document.name,
    state = Buffer.from(Y.encodeStateAsUpdate(document)),
    ack = receipt(document);
  try {
    if (isDemo(id))
      await db.board.upsert({
        where: { id },
        create: { id, state },
        update: { state },
      });
    else await db.board.update({ where: { id }, data: { state } });
    receipts.set(document, ack);
    document.broadcastStateless(ack);
  } catch (error) {
    console.error("Board persistence failed", id, error);
    receipts.set(document, "save-failed");
    document.broadcastStateless("save-failed");
  }
}
export const server = new Server({
  debounce: 450,
  maxDebounce: 2000,
  async onStateless({ document, connection, payload }) {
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
    const hash = credential(token);
    try {
      const role = await permission(hash, documentName);
      connectionConfig.readOnly = role === "VIEWER";
      return { hash, role };
    } catch {
      throw new Error("Access denied");
    }
  },
  async connected({ connection }) {
    await check(connection);
  },
  async beforeHandleMessage({ connection, update }) {
    const message = new IncomingMessage(update);
    message.readVarString();
    // Only the server can broadcast persistence receipts and access changes.
    if (message.readVarUint() === MessageType.BroadcastStateless)
      throw new Error("Server-only message");

    if (!(await check(connection))) throw new Error("Access denied");
  },
  async onLoadDocument({ documentName: id, document }) {
    const board = await db.board.findUnique({ where: { id } });
    if (board) Y.applyUpdate(document, board.state);
    if (board && migratePoints(document))
      await db.board.update({
        where: { id },
        data: { state: Buffer.from(Y.encodeStateAsUpdate(document)) },
      });
    if (board) receipts.set(document, receipt(document));
  },
  async onStoreDocument({ document }) {
    await persist(document);
  },
});
export async function recheck(boardId?: string) {
  const tasks: Promise<boolean>[] = [];
  for (const [id, doc] of server.hocuspocus.documents) {
    if (isDemo(id) || (boardId && boardId !== id)) continue;
    for (const connection of doc.getConnections())
      tasks.push(check(connection));
  }
  await Promise.all(tasks);
}
export async function setup() {
  await server.listen();
  // Idle viewers send no messages, but their access must expire as well.
  setInterval(() => void recheck().catch(console.error), 1000).unref();
}
