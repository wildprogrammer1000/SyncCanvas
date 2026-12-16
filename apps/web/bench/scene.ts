import { drawScene, viewport, pickShape, visible } from "../src/app/scene";
import { prepare } from "../src/app/drawing";
import { hit, world, type Shape, type View } from "../src/app/geometry";

const canvas = document.querySelector("canvas")!;
const compare = document.createElement("canvas");
compare.width = canvas.width;
compare.height = canvas.height;
const ctx = compare.getContext("2d", { willReadFrequently: true })!;
const W = canvas.width,
  H = canvas.height;
function fixture(count: number): Shape[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i),
    order: i,
    x: (i % 50) * 40 + 20,
    y: Math.floor(i / 50) * 30 + 15,
    type: (["circle", "rect", "line", "rect", "rect"] as const)[i % 5]!,
    angle: i % 7 === 0 ? 0.32 : 0,
    w: 18,
    h: i % 5 === 2 ? 4 : 12,
    text: "",
    color: ["#6455e9", "#0da88d", "#287adc"][i % 3]!,
  }));
}
const viewAt = (t: number): View => ({
  x: -400 + 400 * Math.cos((2 * Math.PI * t) / 6000),
  y: 0,
  zoom: 1,
});
const none = new Set<string>();
function frame(
  items: Shape[],
  v: View,
  cull: boolean,
  ctx = canvas.getContext("2d")!,
) {
  prepare(ctx.canvas, ctx, v);
  return drawScene(
    ctx,
    items,
    v,
    none,
    false,
    undefined,
    () => undefined,
    cull ? viewport(v, W, H) : undefined,
  );
}
function verify(items: Shape[]) {
  let picks = 0;
  for (const t of [0, 555, 1234, 2100, 3000]) {
    const v = viewAt(t),
      area = viewport(v, W, H);
    frame(items, v, false, ctx);
    const before = ctx.getImageData(0, 0, W, H).data;
    frame(items, v, true, ctx);
    const after = ctx.getImageData(0, 0, W, H).data;
    if (!before.every((b, i) => b === after[i]))
      throw Error("pixel mismatch at " + t);
    const filtered = items.filter((s) => visible(s, area));
    for (let i = 0; i < 100; i++) {
      const p = world(v, { x: (i * 137) % W, y: (i * 91) % H });
      const expected = items.findLast((s) => hit(s, p, v.zoom))?.id;
      if (expected !== pickShape(filtered, p, v.zoom)?.id)
        throw Error("selection mismatch");
      picks++;
    }
  }
  return { pixelComparisons: 5, picks };
}
async function run(count: number, cull: boolean, ms: number) {
  const items = fixture(count),
    check = verify(items);
  const samples: number[][] = [];
  const start = performance.now() + 1000;
  let previous = 0,
    last = 0;
  // Pointer events are generated in the browser, with the same time-based pan
  // trajectory for each pass. Include JS handling through the final draw call.
  canvas.onpointermove = (e) => {
    const now = performance.now(),
      elapsed = now - start;
    const view = { x: e.clientX, y: 0, zoom: 1 };
    const painted = frame(items, view, cull);
    const end = performance.now();
    if (elapsed >= 0 && previous >= start) {
      const p = world(view, {
        x: (samples.length * 137) % W,
        y: (samples.length * 91) % H,
      });
      const a = performance.now();
      const chosen = pickShape(items, p, view.zoom);
      samples.push([
        elapsed,
        now - previous,
        end - e.timeStamp,
        performance.now() - a,
        painted,
        chosen?.order ?? -1,
      ]);
    }
    previous = now;
  };
  await new Promise<void>((resolve) => {
    function tick() {
      last = performance.now() - start;
      canvas.dispatchEvent(
        new PointerEvent("pointermove", { clientX: viewAt(last).x }),
      );
      if (last < ms) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
  canvas.onpointermove = null;
  return { count, cull, check, duration: last, samples };
}
Object.assign(window, { run });
