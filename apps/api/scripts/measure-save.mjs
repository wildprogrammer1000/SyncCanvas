import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import * as Y from "yjs";
const db = new PrismaClient();
const { id } = await db.board.create({
  data: { state: Buffer.from([0, 0]) },
  select: { id: true },
});
const median = (values) =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)].toFixed(2);
try {
  for (const count of [100, 1000, 10000]) {
    const doc = new Y.Doc(),
      objects = doc.getMap("objects");
    doc.transact(() => {
      for (let i = 0; i < count; i++) {
        const key = crypto.randomUUID();
        objects.set(
          key,
          new Y.Map(
            Object.entries({
              id: key,
              type: "rect",
              order: i,
              x: i * 10,
              y: 40,
              w: 80,
              h: 80,
              angle: 0,
              color: "#6455e9",
              text: "",
            }),
          ),
        );
      }
    });
    const row = objects.values().next().value,
      encode = [],
      write = [];
    let bytes, delta;
    for (let i = 0; i < 12; i++) {
      const vector = Y.encodeStateVector(doc);
      row.set("x", 100 + i);
      delta = Y.encodeStateAsUpdate(doc, vector).length;
      const start = performance.now();
      const state = Buffer.from(Y.encodeStateAsUpdate(doc));
      const mid = performance.now();
      await db.board.updateMany({
        where: { id, generation: 0 },
        data: { state },
      });
      if (i) {
        encode.push(mid - start);
        write.push(performance.now() - mid);
      }
      bytes = state.length;
    }
    console.log({
      count,
      bytes,
      delta,
      encode: median(encode),
      write: median(write),
    });
    doc.destroy();
  }
} finally {
  await db.board.delete({ where: { id } });
  await db.$disconnect();
}
