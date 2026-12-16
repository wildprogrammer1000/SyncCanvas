import { fork } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { expect, test } from "vitest";
import { matchesReceipt } from "../src/app/history";
import { objectStore } from "../src/app/objects";
import type { Shape } from "../src/app/geometry";

test("DB 실패 → 재시도 → 저장 확인 직후 서버 종료 → 새 프로세스에서 복구", async () => {
  const name = "test-" + crypto.randomUUID();
  const expected: Shape = {
    id: "one",
    x: 120,
    y: 250,
    type: "text",
    w: 100,
    h: 32,
    angle: 0,
    text: "다시 열기",
    color: "#6542d7",
    order: 0,
  };
  for (const first of [true, false]) {
    const server = fork(
      "tests/isolated-server.ts",
      first ? ["--fail-first"] : [],
      { cwd: resolve("apps/api"), execArgv: ["--import", "tsx"], silent: true },
    );
    let provider: HocuspocusProvider | undefined;
    const doc = new Y.Doc();
    let items: Shape[] = [],
      error = "",
      saved = false,
      failed = false;
    server.stderr?.on("data", (chunk) => {
      error += chunk;
    });
    try {
      const [url] = await Promise.race([
        once(server, "message"),
        once(server, "exit").then(() => {
          throw Error(error || "unexpected server exit");
        }),
      ]);
      const store = objectStore(doc, (s) => {
        items = s;
      });
      provider = new HocuspocusProvider({
        url,
        name,
        document: doc,
        onStateless: ({ payload }) => {
          if (payload === "save-failed") failed = true;
          if (matchesReceipt(doc, payload)) saved = true;
        },
      });
      await expect.poll(() => provider?.synced).toBe(true);
      if (first) {
        store.add([expected]);
        await expect.poll(() => failed).toBe(true);
        expect(saved).toBe(false);
        provider.sendStateless("retry-save");
      } else {
        expect(items).toEqual([expected]);
        provider.sendStateless("save-status");
      }
      await expect.poll(() => saved).toBe(true);
    } finally {
      if (server.exitCode === null && server.signalCode === null) {
        const closed = once(server, "exit");
        server.kill("SIGKILL");
        await closed;
      }
      provider?.destroy();
      doc.destroy();
    }
  }
}, 25000);
