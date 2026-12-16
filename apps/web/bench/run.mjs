import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { cpus, release, platform } from "node:os";
const out = new URL("../../../portfolio/p7/", import.meta.url);
await mkdir(out, { recursive: true });
const js = await build({
  entryPoints: [new URL("scene.ts", import.meta.url).pathname],
  bundle: true,
  write: false,
});
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1000, height: 600 },
  deviceScaleFactor: 1,
});
const cdp = await page.context().newCDPSession(page);
const summary = {
  chrome: browser.version(),
  cpu: cpus()[0].model,
  os: platform() + " " + release(),
  viewport: [1000, 600, 1],
  columns: [
    "elapsed",
    "interval",
    "inputToDraw",
    "pick",
    "painted",
    "pickedOrder",
  ],
  runs: [],
};
const save = async (name, obj) =>
  writeFile(new URL(name, out), gzipSync(JSON.stringify(obj)));
const percentile = (rows, i, q) =>
  rows.map((row) => row[i]).sort((a, b) => a - b)[
    Math.ceil(rows.length * q) - 1
  ];
try {
  await page.setContent(
    '<style>body{margin:0}canvas{display:block}</style><canvas width="1000" height="600"></canvas>',
  );
  await page.addScriptTag({ content: js.outputFiles[0].text });
  await cdp.send("Profiler.enable");
  for (let repeat = 1; repeat <= 5; repeat++)
    for (const count of [1000, 10000])
      for (const cull of repeat % 2 ? [false, true] : [true, false]) {
        const label = count + "-" + (cull ? "culled" : "full") + "-" + repeat;
        if (repeat === 1) await cdp.send("Profiler.start");
        const data = await page.evaluate(
          ([count, cull]) => window.run(count, cull, 30000),
          [count, cull],
        );
        if (repeat === 1)
          await save(
            label + ".cpuprofile.gz",
            (await cdp.send("Profiler.stop")).profile,
          );
        await save(label + ".json.gz", data);
        const rows = data.samples;
        const result = {
          label,
          ms: Math.round(data.duration),
          frames: rows.length,
          ...data.check,
          paintedMedian: percentile(rows, 4, 0.5),
          ...Object.fromEntries(
            ["frame", "input", "pick"].map((key, i) => [
              key,
              Number(percentile(rows, i + 1, 0.95).toFixed(3)),
            ]),
          ),
        };
        summary.runs.push(result);
        await writeFile(
          new URL("summary.json", out),
          JSON.stringify(summary, null, 2) + "\n",
        );
        console.log(result);
      }
} finally {
  await browser.close();
}
