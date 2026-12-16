// Recompute nearest-rank percentiles from the archived frames without Chrome.
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const out = new URL("../../../portfolio/p7/", import.meta.url);
const load = async (name) => {
  const data = await readFile(new URL(name, out));
  return JSON.parse(name.endsWith(".gz") ? gunzipSync(data) : data);
};
const summary = await load("summary.json");
const rank = (values, q) =>
  values.slice().sort((a, b) => a - b)[Math.ceil(values.length * q) - 1];
assert.equal(
  summary.runs.length,
  20,
  "Expected all four conditions × five passes",
);
const table = [];
for (const count of [1000, 10000])
  for (const mode of ["full", "culled"]) {
    const prefix = count + "-" + mode + "-";
    const profile = await load(prefix + "1.cpuprofile.gz");
    assert(profile.nodes.length && profile.samples.length);
    const runs = [];
    for (let n = 1; n <= 5; n++) {
      const label = prefix + n;
      const run = summary.runs.find((r) => r.label === label);
      const {
        duration,
        samples,
        check,
        cull,
        count: size,
      } = await load(label + ".json.gz");
      assert.equal(size, count);
      assert.equal(cull, mode === "culled");
      assert(
        duration >= 30000 &&
          run.frames === samples.length &&
          samples.length > 0,
      );
      assert.deepEqual(check, { pixelComparisons: 5, picks: 500 });
      assert.equal(
        rank(
          samples.map((row) => row[4]),
          0.5,
        ),
        run.paintedMedian,
      );
      assert(
        samples.every(
          (row) =>
            row.length === summary.columns.length && row.every(Number.isFinite),
        ),
      );
      for (const [i, key] of ["frame", "input", "pick"].entries()) {
        assert.equal(
          Number(
            rank(
              samples.map((s) => s[i + 1]),
              0.95,
            ).toFixed(3),
          ),
          run[key],
        );
      }
      if (count === 10000 && cull)
        assert(run.frame <= 33 && run.input <= 50, label + " missed target");
      runs.push(run);
    }
    const result = { count, mode };
    for (const key of ["frame", "input", "pick", "paintedMedian"]) {
      const values = runs.map((r) => r[key]);
      result[key] = rank(values, 0.5);
      result[key + "Max"] = Math.max(...values);
    }
    table.push(result);
  }
console.table(table);
