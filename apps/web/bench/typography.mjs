import { build } from "esbuild";
import { chromium, webkit } from "@playwright/test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const js = await build({
  stdin: {
    contents: `
export {layoutText,fitText} from "./typography";
export {layoutFrame} from "./auto-layout";
export {drawScene,viewport} from "./scene";
export {readyFonts} from "./webfonts";
`,
    resolveDir: new URL("../src/app", import.meta.url).pathname,
  },
  bundle: true,
  write: false,
  globalName: "sc",
});
const browser = process.argv.includes("--webkit")
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  await p.route("http://fixture.test/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/")
      return route.fulfill({
        contentType: "text/html",
        body: '<canvas width="1000" height="600"></canvas>',
      });
    const body = await readFile(new URL("../public" + path, import.meta.url));
    return route.fulfill({
      body,
      contentType: path.endsWith(".woff2")
        ? "font/woff2"
        : "application/octet-stream",
    });
  });
  await p.goto("http://fixture.test/");
  await p.addScriptTag({ content: js.outputFiles[0].text });
  const result = await p.evaluate(async () => {
    const base = {
      type: "text",
      font: "noto",
      size: 16,
      box: "height",
      w: 390,
      h: 24,
      x: 0,
      y: 0,
      text: "가".repeat(23),
      id: "body",
      angle: 0,
      order: 1,
      color: "#333333",
      sizingX: "fill",
    };
    if (
      !(await sc.readyFonts([base, { ...base, font: "code" }])).every(Boolean)
    )
      throw Error("font load");
    const card = [390, 320, 390].map((w) => {
      const { placed, frame } = sc.layoutFrame(
        {
          ...base,
          type: "frame",
          layout: "column",
          sizingY: "hug",
          padding: 12,
          w,
        },
        [base, { ...base, id: "button", type: "rect", h: 40 }],
      );
      return [
        placed.get("body").size,
        placed.get("body").h,
        placed.get("button").y,
        frame.h,
        sc.layoutText(placed.get("body")).pieces.map((p) => p.y),
      ];
    });
    const family = "👨‍👩‍👧‍👦";
    const pieces = sc.layoutText({
      ...base,
      w: 4,
      text: family + "\n\n한글",
    }).pieces;
    if (pieces[0].text !== family) throw Error("emoji split");
    let calls = 0;
    const measure = CanvasRenderingContext2D.prototype.measureText;
    CanvasRenderingContext2D.prototype.measureText = function (...args) {
      calls++;
      return measure.apply(this, args);
    };
    const runs = [],
      canvas = document.querySelector("canvas"),
      ctx = canvas.getContext("2d");
    const p95 = (values) =>
      values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
    for (const n of [1000, 10000]) {
      const items = Array.from({ length: n }, (_, i) => ({
        ...base,
        id: String(i),
        order: i,
        x: (i % 30) * 220 + 110,
        y: Math.floor(i / 30) * 65 + 40,
        w: 210,
        text: n + " 모바일 카드 " + i,
      }));
      const start = performance.now();
      calls = 0;
      items.forEach(sc.fitText);
      const cold = performance.now() - start,
        coldMeasures = calls;
      const edits = [],
        switches = [],
        intervals = [];
      let prev;
      for (let i = 0; i < 36; i++) {
        const now = await new Promise(requestAnimationFrame);
        if (prev) intervals.push(now - prev);
        prev = now;
        const v = { zoom: 1 + i / 100, x: 0, y: 0 };
        const render = () => {
          ctx.setTransform(v.zoom, 0, 0, v.zoom, 0, 0);
          ctx.clearRect(0, 0, 1000, 600);
          sc.drawScene(
            ctx,
            items,
            v,
            new Set(),
            false,
            undefined,
            () => undefined,
            sc.viewport(v, 1000, 600),
          );
        };
        let t = performance.now();
        items[i] = sc.fitText({ ...items[i], font: "code" });
        render();
        switches.push(performance.now() - t);
        t = performance.now();
        items[i] = sc.fitText({ ...items[i], text: items[i].text + "!" });
        render();
        edits.push(performance.now() - t);
      }
      const before = calls;
      for (let i = 0; i < 10; i++) {
        const v = { zoom: 1 + i / 10, x: 0, y: 0 };
        sc.drawScene(
          ctx,
          items,
          v,
          new Set(),
          false,
          undefined,
          () => undefined,
          sc.viewport(v, 1000, 600),
        );
      }
      runs.push({
        n,
        cold,
        coldMeasures,
        switchP95: p95(switches),
        inputP95: p95(edits),
        frameP95: p95(intervals),
        zoomMeasures: calls - before,
      });
    }
    return { card, runs };
  });
  console.log(browser.version(), JSON.stringify(result));
  assert.deepEqual(result.card[0], result.card[2]);
  assert.equal(result.card[1][0], 16);
  assert.ok(result.card[1][2] > result.card[0][2]);
  for (const run of result.runs) assert.equal(run.zoomMeasures, 0);
} finally {
  await browser.close();
}
