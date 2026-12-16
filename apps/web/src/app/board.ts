import { styleValues, styleFrom, usedFonts } from "./text-styles";
import { textDraft } from "./rich-text";
import type { Character } from "./geometry";
import { metrics, fitText, sizeOf, layoutText } from "./typography";
import { loadFont, readyFonts, watchFonts } from "./webfonts";
import { automatic } from "./auto-layout";
import { resizeTree } from "./constraints";
import { IndexeddbPersistence } from "y-indexeddb";
import { offlineName, prepareShell } from "./offline";
import { selectable } from "./clipping";
import { arrange, expand, snap, type Align, type Guides } from "./arrange";
import { boardAssets } from "./assets";
import { output } from "./output";
import { reviews, type Review } from "./reviews";
import { localHistory, matchesReceipt } from "./history";
import { presence, type Person } from "./presence";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import {
  hit,
  absolute,
  local,
  type Shape,
  type Typography,
  type Kind,
  type Point,
  type View,
  angleLabel,
  rotationHandle,
  fit,
  handles,
  origin,
  turn,
  resizeShape,
  screen,
  world,
  zoomAt,
} from "./geometry";
import {
  container,
  flags,
  fitted,
  descendants,
  makeFrame,
  rotateItems,
} from "./frames";
import { marquee, paint, prepare } from "./drawing";
import { drawScene, viewport, pickShape } from "./scene";
import { objectStore } from "./objects";
export type Tool = "select" | "pan" | Exclude<Kind, "image" | "group">;
export const colors = [
  "#6455e9",
  "#ff815c",
  "#0da88d",
  "#287adc",
  "#e54e83",
  "#24243c",
];
type Panel = {
  local: boolean;
  localWriting: boolean;
  unsent: boolean;
  localError: boolean;
  notes: Review[];
  assetError: boolean;
  canUndo: boolean;
  canRedo: boolean;
  people: Person[];
  save: "idle" | "pending" | "saved" | "error";

  status: "loading" | "online" | "offline";
  syncing: boolean;
  items: Shape[];
  selected: string[];
  failed: boolean;
  simulate: boolean;
  zoom: number;
  tool: Tool;
};
export const initial: Panel = {
  local: false,
  localWriting: false,
  unsent: false,
  localError: false,
  notes: [],
  assetError: false,
  canUndo: false,
  canRedo: false,
  people: [],
  save: "idle",
  status: "loading",
  syncing: false,
  items: [],
  selected: [],
  failed: false,
  simulate: false,
  zoom: 1,
  tool: "select",
};
type Drag = {
  id: number;
  kind: Tool | "move" | "rotate" | "resize";
  view: View;
  start: Point;
  end: Point;
  base: Shape[];
  previous: string[];
  handle?: { u: number; v: number };
  preview: Shape[];
  guides?: Guides;
  target?: Shape;
  shift: boolean;
};
export function mountBoard(
  canvas: HTMLCanvasElement,
  name: string,
  editable: boolean,
  update: (p: Panel) => void,
  token?: string,
  denied?: (changed?: boolean) => void,
  username?: string,
  generation = 0,
) {
  const doc = new Y.Doc(),
    ctx = canvas.getContext("2d")!;
  const angleBadge = document.createElement("span");
  angleBadge.className = "rotation-angle";
  angleBadge.hidden = true;
  canvas.parentElement!.appendChild(angleBadge);
  let peers: ReturnType<typeof presence> | undefined;
  let panel = initial,
    view = origin,
    space = false,
    drag: Drag | null = null,
    draft: Shape | null = null,
    input: HTMLTextAreaElement | null = null,
    frame = 0,
    target = 1;
  const room = generation ? name + "~" + generation : name;
  let disposed = false;
  const offline =
    editable && !!token && !!username && !token.startsWith("share:");
  const cache =
    offline && typeof indexedDB !== "undefined"
      ? new IndexeddbPersistence(offlineName(username, room), doc)
      : null;
  const failLocal = () => {
    if (!disposed)
      publish({ local: false, localError: true, localWriting: false });
  };
  const assets = boardAssets(
    name,
    token,
    draw,
    () => publish({ assetError: true }),
    cache,
  );
  const comments = reviews(doc, (notes) => publish({ notes, save: "pending" }));
  let unavailable = new Set<string>();
  let reflowing = false;
  const store = objectStore(doc, (items) => {
    void readyFonts(items);
    const state = flags(items);
    unavailable = new Set([...state.hidden, ...state.locked]);
    if (drag?.base.length && ["resize", "rotate", "move"].includes(drag.kind)) {
      const ids = new Map(items.map((s) => [s.id, s.parent ?? ""]));
      if (
        drag.base.some(
          (s) =>
            ids.get(s.id) !== (s.parent ?? "") ||
            (panel.selected.includes(s.id) && unavailable.has(s.id)),
        )
      )
        drag = null;
    }
    publish({
      items,
      ...(reflowing ? {} : { save: "pending" as const }),
      selected: panel.selected.length
        ? expand(
            items,
            panel.selected.filter((id) => !unavailable.has(id)),
          )
        : panel.selected,
    });
  });
  const unwatch = watchFonts(() => {
    if (!disposed) {
      reflowing = true;
      try {
        store.refresh();
        input?.dispatchEvent(new Event("input"));
      } finally {
        reflowing = false;
      }
    }
  });
  void loadFont({ font: "noto" });
  const styles = doc.getMap<{ name: string; value: Typography }>("textStyles");
  styles.observe(() => publish({ save: "pending" }));
  const history = localHistory(doc, publish);
  function undo(redo = false) {
    if (!writable() || input || drag) return;
    if (redo) history.redo();
    else history.undo();
    canvas.focus();
  }
  const writable = () =>
    editable && (panel.status === "online" || panel.local) && !panel.failed;
  const chosen = () => {
    const ids = new Set(panel.selected);
    return panel.items.filter((s) => ids.has(s.id));
  };
  const subtree = () => descendants(panel.items, panel.selected);
  const top = () =>
    panel.items.reduce((max, s) => Math.max(max, s.order), -1) + 1;
  function publish(change: Partial<Panel>) {
    panel = { ...panel, ...change };
    update(panel);
    draw();
  }
  let previewFace: string | undefined;
  function draw() {
    peers?.render(view, panel.items, panel.selected);
    prepare(canvas, ctx, view);
    canvas.style.cursor =
      drag?.kind === "pan"
        ? "grabbing"
        : space || panel.tool === "pan"
          ? "grab"
          : panel.tool === "select"
            ? "default"
            : panel.tool === "text"
              ? "text"
              : "crosshair";
    const selected = new Set(panel.selected);
    drawScene(
      ctx,
      panel.items,
      view,
      selected,
      writable() && selected.size === 1,
      drag?.preview ??
        (previewFace
          ? chosen().map((s) => fitText({ ...s, font: previewFace }))
          : undefined),
      assets.get,
      viewport(
        view,
        canvas.width / devicePixelRatio,
        canvas.height / devicePixelRatio,
      ),
    );
    if (drag?.target) {
      ctx.save();
      const f = drag.target;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.lineWidth = 3 / view.zoom;
      ctx.strokeStyle = "#6551ef";
      ctx.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h);
      ctx.restore();
    }
    angleBadge.hidden = drag?.kind !== "rotate";
    if (drag?.kind === "rotate") {
      const shape = drag.preview[0] ?? drag.base[0]!;
      const handle = screen(view, rotationHandle(shape, view.zoom));
      angleBadge.textContent = angleLabel(shape.angle);
      angleBadge.style.left = `clamp(32px, ${handle.x}px, 100% - 32px)`;
      angleBadge.style.top = `clamp(0px, ${handle.y}px, 100%)`;
      angleBadge.classList.toggle("below", handle.y < 48);
    }
    if (drag?.guides) {
      const { x, y } = drag.guides;
      ctx.save();
      ctx.strokeStyle = "#e6378a";
      ctx.lineWidth = 1 / view.zoom;
      ctx.beginPath();
      if (x !== undefined) {
        ctx.moveTo(x, -view.y / view.zoom);
        ctx.lineTo(x, (canvas.clientHeight - view.y) / view.zoom);
      }
      if (y !== undefined) {
        ctx.moveTo(-view.x / view.zoom, y);
        ctx.lineTo((canvas.clientWidth - view.x) / view.zoom, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (draft) {
      ctx.globalAlpha = 0.5;
      paint(ctx, draft, view.zoom, false, false);
      ctx.globalAlpha = 1;
    }
    if (drag?.kind === "select") marquee(ctx, drag.start, drag.end, view.zoom);
  }
  function resize() {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener("resize", resize);
  if (offline) {
    if (!cache) failLocal();
    else {
      void prepareShell().catch(() => {
        if (!disposed && navigator.onLine) publish({ localError: true });
      });
      void cache.whenSynced
        .then(async () => {
          if (disposed) return;
          cache.db?.addEventListener("abort", failLocal);
          cache.db?.addEventListener("versionchange", () => {
            cache.db?.close();
            if (!disposed) denied?.();
          });
          const ack = await cache.get("receipt");
          if (disposed) return;
          publish({
            local: true,
            ...(!navigator.onLine ? { status: "offline" as const } : {}),
            unsent: panel.save === "pending" && !matchesReceipt(doc, ack ?? ""),
          });
          if (panel.status === "online") provider.sendStateless("save-status");
        })
        .catch(failLocal);
      let revision = 0;
      doc.on("update", (_u, _origin, _doc, tx) => {
        if (!tx.local && _origin !== null) return;
        const writing = panel.status !== "online" && panel.local && !!cache.db;
        publish({ unsent: true, localWriting: writing });
        const current = ++revision;
        if (!writing || !cache.db) return;
        // y-indexeddb registered its write listener first. A read on the same
        // store cannot finish until that write transaction has committed.
        try {
          const barrier = cache.db.transaction("updates", "readonly");
          barrier.objectStore("updates").count();
          barrier.oncomplete = () => {
            if (!disposed && current === revision)
              publish({ localWriting: false });
          };
          barrier.onabort = failLocal;
        } catch {
          failLocal();
        }
      });
    }
  }
  let wasSynced = false;
  const provider = new HocuspocusProvider({
    url: process.env.NEXT_PUBLIC_WS_URL || "ws://127.0.0.1:4101",
    name: room,
    document: doc,
    token: name.startsWith("demo-")
      ? editable
        ? "trial-edit"
        : "trial-view"
      : offline
        ? "edit:" + token
        : (token ?? ""),
    onAuthenticationFailed: () => {
      if (!disposed) denied?.();
    },
    onStateless: ({ payload }) => {
      if (payload === "demo-expired") denied?.();
      else if (payload === "generation-changed") location.reload();
      else if (payload === "access-changed") denied?.(true);
      else if (payload === "save-failed") publish({ save: "error" });
      else if (matchesReceipt(doc, payload)) {
        publish({ save: "saved", unsent: false });
        void cache?.set("receipt", payload).catch(failLocal);
      }
    },
    onSynced: ({ state }) => {
      if (state) {
        if (wasSynced) provider.sendStateless("reconnected");
        wasSynced = true;
        publish({ status: "online" });
        provider.sendStateless("save-status");
        if (!editable && canvas.clientWidth < 700) fitAll();
      }
    },
    onUnsyncedChanges: ({ number }) => publish({ syncing: number > 0 }),
    onDisconnect: () => {
      if (!panel.local) {
        cancel();
        finishText(false);
      }
      publish({ status: "offline" });
    },
  });
  const disconnect = () => {
    provider.disconnect();
    publish({ status: "offline" });
  };
  const reconnect = () => {
    void provider.connect();
    publish({ assetError: false });
    assets.retry();
  };
  if (offline) {
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    if (!navigator.onLine) disconnect();
  }
  peers = presence(canvas, provider, username, (people) => publish({ people }));
  peers.render(view, panel.items, panel.selected);
  function pos(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  const center = () => ({
    x: canvas.clientWidth / 2,
    y: canvas.clientHeight / 2,
  });
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    target = view.zoom;
  }
  function setView(next: View) {
    view = next;
    if (view.zoom === panel.zoom) draw();
    else publish({ zoom: view.zoom });
  }
  function zoom(scale: number, p = center()) {
    if (drag || input) return;
    stop();
    setView(zoomAt(view, p, scale));
    target = view.zoom;
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    if (drag || input) return;
    const p = pos(e),
      delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    target = Math.max(
      0.01,
      Math.min(
        4,
        (frame ? target : view.zoom) *
          Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.002)),
      ),
    );
    cancelAnimationFrame(frame);
    function tick() {
      const next = view.zoom + (target - view.zoom) * 0.45;
      const done = Math.abs(next - target) < 0.0005;
      setView(zoomAt(view, p, done ? target : next));
      frame = done ? 0 : requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  function fitAll() {
    if (drag || input) return;
    stop();
    setView(fit(panel.items, canvas.clientWidth, canvas.clientHeight));
  }
  function cancel() {
    if (!drag) {
      draw();
      return;
    }
    const g = drag;
    drag = null;
    view = g.view;
    const ids = new Set(panel.items.map((s) => s.id));
    publish({ selected: g.previous.filter((id) => ids.has(id)) });
  }
  function setTool(tool: Tool) {
    cancel();
    canvas.focus();
    publish({
      tool,
      selected: tool === "select" || tool === "pan" ? panel.selected : [],
    });
  }
  function destination(p: Point, exclude: Shape[] = []) {
    const ids = new Set(exclude.map((s) => s.id)),
      allowed = selectable(panel.items);
    return panel.items.findLast(
      (s) =>
        s.type === "frame" &&
        !ids.has(s.id) &&
        allowed(s, p) &&
        hit(s, p, view.zoom),
    );
  }
  function create(type: Kind, p: Point): Shape {
    const order = top();
    return {
      id: crypto.randomUUID(),
      type,
      parent: destination(p)?.id ?? "",
      ...(type === "frame"
        ? {
            clip: true,
            fill: "#ffffff",
            name:
              "프레임 " +
              (1 + panel.items.filter((s) => s.type === "frame").length),
          }
        : {}),
      ...p,
      w: type === "circle" ? 64 : 120,
      h:
        type === "line"
          ? 4
          : type === "text"
            ? 32
            : type === "circle"
              ? 64
              : 80,
      angle: 0,
      order,
      text: "",
      color: type === "text" ? "#24243c" : colors[order % 3]!,
    };
  }
  function finishText(save: boolean) {
    const el = input;
    if (!el) return;
    input = null;
    el.onblur = null;
    if (save) el.dispatchEvent(new Event("commit"));
    el.dispatchEvent(new Event("cleanup"));
    el.remove();
    draw();
  }
  function edit(s: Shape, fresh = false) {
    if (!writable() || input) return;
    stop();
    const el = (input = document.createElement("textarea"));
    el.className = "canvas-text";
    el.setAttribute("aria-label", "텍스트 입력");
    el.value = s.text;
    const m = metrics(s),
      p = screen(view, s),
      z = view.zoom;
    el.wrap = s.box === "width" ? "off" : "soft";
    el.placeholder = "텍스트 입력";
    Object.assign(el.style, {
      left: p.x - (s.w * z) / 2 + "px",
      top: p.y - (s.h * z) / 2 + "px",
      transformOrigin: s.w / 2 + "px " + s.h / 2 + "px",
      transform:
        "translate(" +
        ((z - 1) * s.w) / 2 +
        "px," +
        ((z - 1) * s.h) / 2 +
        "px) rotate(" +
        s.angle +
        "rad) scale(" +
        z +
        ")",
      font: m.font,
      fontKerning: m.kerning,
      lineHeight: m.height + "px",
      letterSpacing: m.spacing + "px",
      color: s.color,
      textAlign: s.justify ?? "left",
      textDecoration: m.decoration,
      overflowWrap: "anywhere",
      border: "none",
    });
    function grow() {
      const layout = layoutText({
        ...s,
        runs: undefined,
        text: el.value,
        limit: 0,
      });
      el.style.width =
        (s.box === "width" ? Math.max(100, layout.w + 2) : s.w) + "px";
      el.style.height =
        Math.max(s.box === "fixed" ? s.h : 0, layout.h + 2) + "px";
      el.style.height =
        Math.max(parseFloat(el.style.height), el.scrollHeight) + "px";
    }
    const editing = fresh ? undefined : textDraft(doc, s);
    el.addEventListener("cleanup", () => editing?.destroy());
    el.oninput = () => {
      editing?.update(el.value);
      grow();
    };
    el.addEventListener("commit", () => {
      const text = el.value;
      if (
        !writable() ||
        !text.trim() ||
        text === s.text ||
        unavailable.has(s.id)
      )
        return;
      const next = fitText({
        ...s,
        size: sizeOf(s),
        box: s.box ?? "width",
        text,
        runs: undefined,
      });
      if (fresh) store.add([next]);
      else if (editing) {
        editing.update(text);
        doc.transact(() => {
          editing.commit();
          if (!s.size)
            store.change([s], [{ ...s, size: sizeOf(s), box: "width" }]);
        });
      } else store.change([s], [next]);
      publish({ selected: [s.id], tool: "select" });
    });
    el.onkeydown = (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        finishText(e.key === "Enter");
        canvas.focus();
      }
    };
    el.onblur = () => finishText(true);
    canvas.parentElement!.appendChild(el);
    grow();
    el.focus();
    el.select();
  }
  function pick(p: Point, deep = false, step = false) {
    const leaf = pickShape(panel.items, p, view.zoom);
    if (!leaf || deep) return leaf;
    const index = new Map(panel.items.map((s) => [s.id, s]));
    const path = [leaf];
    while (path.at(-1)!.parent) {
      const parent = index.get(path.at(-1)!.parent!);
      if (!parent) break;
      path.push(parent);
    }
    path.reverse();
    const i = path.findIndex((s) => panel.selected.includes(s.id));
    if (i >= 0) return path[Math.min(path.length - 1, i + (step ? 1 : 0))];
    const sibling = chosen()[0]?.parent;
    return (sibling && path.find((s) => s.parent === sibling)) || path[0];
  }
  function selection(id: string, shift: boolean) {
    if (unavailable.has(id)) return panel.selected;
    const hit = expand(panel.items, [id]);
    const prev = panel.selected;
    return shift
      ? prev.includes(id)
        ? prev.filter((x) => !hit.includes(x))
        : expand(panel.items, [...prev, ...hit])
      : hit;
  }
  const fingers = new Map<number, Point>();
  let gesture: { distance: number; center: Point; view: View } | undefined;
  function touchPair() {
    const [a, b] = [...fingers.values()];
    if (!a || !b) return;
    return {
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      view,
    };
  }
  function down(e: PointerEvent) {
    if (e.pointerType === "touch" && !editable) {
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, pos(e));
      if (fingers.size > 1) {
        cancel();
        stop();
        gesture = touchPair();
        return;
      }
    }

    if (
      drag ||
      ![0, 1].includes(e.button) ||
      (panel.status !== "online" && !panel.local)
    )
      return;
    if (input) {
      finishText(true);
      canvas.focus();
      return;
    }
    canvas.focus();
    stop();
    e.preventDefault();
    const start = world(view, pos(e)),
      previous = panel.selected;
    let kind: Drag["kind"] =
      space || e.button === 1 || (!editable && e.pointerType === "touch")
        ? "pan"
        : panel.tool;
    let base: Shape[] = [],
      handle: Drag["handle"];
    if (kind === "select") {
      const one = chosen()[0];
      if (writable() && one && previous.length === 1)
        handle = handles(one, view.zoom).find(
          (h) => Math.hypot(h.x - start.x, h.y - start.y) * view.zoom <= 7,
        );
      const item = pick(start, e.ctrlKey || e.metaKey);
      if (handle) {
        kind = handle.u ? "resize" : "rotate";
        base = subtree();
      } else if (item) {
        const selected =
          !e.shiftKey && previous.includes(item.id)
            ? previous
            : selection(item.id, e.shiftKey);
        publish({ selected });
        if (!writable() || !selected.includes(item.id)) return;
        kind = "move";
        base = subtree();
      }
    } else if (kind !== "pan") {
      if (!writable()) return;
      base = [create(kind, start)];
    }
    drag = {
      kind,
      base,
      handle,
      id: e.pointerId,
      previous,
      start,
      end: start,
      view,
      preview: [],
      shift: e.shiftKey,
    };
    canvas.setPointerCapture(e.pointerId);
    draw();
  }
  function move(e: PointerEvent) {
    if (fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, pos(e));
      const pair = touchPair();
      if (gesture && pair) {
        const v = zoomAt(
          gesture.view,
          gesture.center,
          (gesture.view.zoom * pair.distance) / gesture.distance,
        );
        setView({
          ...v,
          x: v.x + pair.center.x - gesture.center.x,
          y: v.y + pair.center.y - gesture.center.y,
        });
        return;
      }
    }

    const g = drag;
    if (!g || g.id !== e.pointerId) return;
    const end = (g.end = world(g.view, pos(e))),
      a = g.start,
      dx = end.x - a.x,
      dy = end.y - a.y,
      s = g.base[0]!;
    const distance = Math.hypot(dx, dy);
    switch (g.kind) {
      case "pan":
        view = {
          ...g.view,
          x: g.view.x + dx * view.zoom,
          y: g.view.y + dy * view.zoom,
        };
        break;
      case "select":
        break;
      case "move":
        g.preview = g.base.map((item) => ({
          ...item,
          x: item.x + dx,
          y: item.y + dy,
        }));
        g.target = destination(end, g.base);
        g.guides = undefined;
        if (!e.altKey && distance * view.zoom > 2) {
          const moving = new Set(g.base.map((s) => s.id));
          const result = snap(
            g.preview,
            panel.items.filter(
              (s) => !moving.has(s.id) && !unavailable.has(s.id),
            ),
            view.zoom,
          );
          g.preview = result.items;
          g.guides = result.guides;
        }
        break;
      case "resize":
        g.preview = resizeTree(
          g.base,
          resizeShape(s, end, g.handle!.u, g.handle!.v),
          s.type === "frame" && (e.ctrlKey || e.metaKey),
        );
        break;
      case "rotate":
        g.preview = rotateItems(
          g.base,
          s.angle +
            Math.atan2(end.y - s.y, end.x - s.x) -
            Math.atan2(a.y - s.y, a.x - s.x),
          e.ctrlKey || e.altKey,
        );
        break;
      default: {
        const mid = { x: a.x + dx / 2, y: a.y + dy / 2 };
        g.preview = [
          distance * view.zoom < 4
            ? s
            : g.kind === "line"
              ? { ...s, ...mid, w: distance, angle: Math.atan2(dy, dx) }
              : {
                  ...s,
                  ...mid,
                  w: Math.max(4, Math.abs(dx)),
                  h: Math.max(4, Math.abs(dy)),
                },
        ];
      }
    }
    draw();
  }
  function release(e: PointerEvent) {
    if (fingers.delete(e.pointerId)) gesture = touchPair();
  }
  function up(e: PointerEvent) {
    release(e);

    if (!drag || drag.id !== e.pointerId) return;
    move(e);
    const g = drag;
    drag = null;
    const { kind, start: a, end: b, preview } = g;
    if (kind === "select") {
      const allowed = selectable(panel.items);
      const hits = panel.items
        .filter(
          (s) =>
            allowed(s, s) &&
            s.x >= Math.min(a.x, b.x) &&
            s.x <= Math.max(a.x, b.x) &&
            s.y >= Math.min(a.y, b.y) &&
            s.y <= Math.max(a.y, b.y),
        )
        .map((s) => s.id);
      publish({
        selected: expand(
          panel.items,
          g.shift ? [...g.previous, ...hits] : hits,
        ),
      });
    } else if (
      kind === "pan" &&
      e.pointerType === "touch" &&
      !editable &&
      Math.hypot(b.x - a.x, b.y - a.y) * view.zoom < 4
    ) {
      const s = pick(a);
      publish({ selected: s ? selection(s.id, false) : [] });
    } else if (kind !== "pan" && writable()) {
      if (kind === "resize" || kind === "rotate" || kind === "move") {
        if (Math.hypot(a.x - b.x, a.y - b.y) * view.zoom >= 1) {
          if (kind === "move" && !e.metaKey && !e.ctrlKey) {
            const roots = new Set(panel.selected);
            const map = new Map(panel.items.map((s) => [s.id, s]));
            for (const s of preview)
              if (roots.has(s.id)) {
                let p = map.get(s.parent ?? "");
                while (p?.type === "group") p = map.get(p.parent ?? "");
                if (p?.id !== g.target?.id) s.parent = g.target?.id ?? "";
              }
          }
          if (kind === "resize" && automatic(g.base[0])) {
            preview[0]!.sizingX = "fixed";
            preview[0]!.sizingY = "fixed";
            store.change(g.base, preview, true);
          } else store.change(g.base, preview);
        }
      } else if (kind === "text") {
        const click = Math.hypot(a.x - b.x, a.y - b.y) * view.zoom < 4;
        edit(
          {
            ...preview[0]!,
            ...(click ? { x: a.x + 60, y: a.y + 16 } : {}),
            box: click ? "width" : "fixed",
            font: "noto",
            size: 24,
            weight: 400,
          },
          true,
        );
      } else if (panel.simulate && kind === "circle") {
        draft = preview[0]!;
        publish({ failed: true, simulate: false });
      } else {
        store.add(preview);
        if (kind === "frame")
          publish({ tool: "select", selected: [preview[0]!.id] });
      }
    }
    draw();
  }
  function frameSelection() {
    wrapSelection("frame");
  }
  function autoLayout() {
    if (!writable() || input || drag || !chosen().length) return;
    const items = chosen();
    if (items.length === 1 && container(items[0]!)) {
      const box = items[0]!;
      store.change(
        [box],
        [
          {
            ...box,
            type: "frame",
            layout: "row",
            sizingX: "hug",
            sizingY: "hug",
          },
        ],
      );
    } else wrapSelection("frame", true);
    canvas.focus();
  }
  function wrapSelection(type: "frame" | "group", flow = false) {
    if (!writable() || drag || input) return;
    const items = chosen();
    if (
      !items.length ||
      items.some((s) => (s.parent || "") !== (items[0]!.parent || ""))
    )
      return;
    const box = fitted({ ...makeFrame(items), type }, items);
    if (type === "frame")
      box.name =
        "프레임 " + (panel.items.filter((s) => s.type === "frame").length + 1);
    if (flow)
      Object.assign(box, { layout: "row", sizingX: "hug", sizingY: "hug" });
    doc.transact(() => {
      store.add([box]);
      store.change(
        items,
        items.map((s) => ({ ...s, parent: box.id })),
      );
    });
    publish({ selected: [box.id] });
    canvas.focus();
  }
  function unframe() {
    if (!writable() || drag || input) return;
    const items = chosen(),
      box = items[0];
    if (!box) return;
    if (items.length === 1 && container(box)) {
      const kids = panel.items.filter((s) => s.parent === box.id);
      doc.transact(() => {
        store.change(
          kids,
          kids.map((s) => ({ ...s, parent: box.parent ?? "" })),
        );
        store.remove([box.id]);
      });
      publish({ selected: kids.map((s) => s.id) });
    }
    canvas.focus();
  }
  function organize(mode: Align | "group" | "ungroup") {
    if (!writable() || drag || input) return;
    const items = chosen();
    if (!items.length) return;
    if (mode === "group") {
      if (items.length >= 2) wrapSelection("group");
    } else if (mode === "ungroup") unframe();
    else {
      const aligned = arrange(items, mode);
      const offsets = new Map(
        items.map((s, i) => [
          s.id,
          { x: aligned[i]!.x - s.x, y: aligned[i]!.y - s.y },
        ]),
      );
      const before = subtree();
      store.change(
        before,
        before.map((s) => {
          const delta = offsets.get(s.id) ?? offsets.get(s.parent!)!;
          offsets.set(s.id, delta);
          return { ...s, x: s.x + delta.x, y: s.y + delta.y };
        }),
      );
    }
    canvas.focus();
  }
  function action(kind: "delete" | "duplicate" | "raise" | "lower") {
    if (!writable() || drag || input) return;
    const group = subtree();
    if (!group.length) return;
    if (kind === "delete") store.remove(group.map((s) => s.id));
    else if (kind === "duplicate") {
      const groups = new Map(
        [...new Set(group.map((s) => s.group).filter(Boolean))].map((id) => [
          id,
          crypto.randomUUID(),
        ]),
      );
      const ids = new Map(group.map((s) => [s.id, crypto.randomUUID()]));
      const firstOrder = top();
      const copies = group.map((s, i) => ({
        ...s,
        id: ids.get(s.id)!,
        parent: ids.get(s.parent ?? "") ?? s.parent ?? "",
        group: s.group ? groups.get(s.group)! : "",
        x: s.x + 24,
        y: s.y + 24,
        order: firstOrder + i,
      }));
      store.add(copies);
      publish({
        selected: panel.selected.map((id) => ids.get(id)!),
        tool: "select",
      });
    } else {
      const items = panel.items.filter(
          (s) =>
            s.parent === group[0]!.parent || (!s.parent && !group[0]!.parent),
        ),
        step = kind === "raise" ? 1 : -1;
      const selected = new Set(panel.selected);
      for (
        let i = step === 1 ? items.length - 1 : 0;
        i >= 0 && i < items.length;
        i -= step
      ) {
        const s = items[i]!,
          next = items[i + step];
        if (selected.has(s.id) && next && !selected.has(next.id)) {
          items[i] = next;
          items[i + step] = s;
        }
      }
      store.change(
        items,
        items.map((s, order) => ({ ...s, order })),
      );
    }
    canvas.focus();
  }
  function reveal(item: Shape) {
    const p = screen(view, item),
      mid = center();
    if (
      Math.abs(p.x - mid.x) < mid.x - 20 &&
      Math.abs(p.y - mid.y) < mid.y - 20
    )
      return;
    stop();
    setView({
      ...view,
      x: mid.x - item.x * view.zoom,
      y: mid.y - item.y * view.zoom,
    });
  }
  function key(e: KeyboardEvent) {
    if (e.code === "Space" && e.type === "keyup") {
      space = false;
      draw();
      return;
    }
    if (
      e.type !== "keydown" ||
      input ||
      document.querySelector("dialog[open]") ||
      e.isComposing ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    )
      return;
    if (e.key === "Escape") {
      if (drag) cancel();
      else publish({ selected: [], tool: "select" });
      return;
    }
    if (
      e.code === "Space" &&
      (e.target === canvas || e.target === document.body)
    ) {
      e.preventDefault();
      space = true;
      draw();
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (
      !mod &&
      !e.altKey &&
      e.target === canvas &&
      !drag &&
      panel.selected.length &&
      writable()
    ) {
      const step = e.shiftKey ? 10 : 1;
      const dx =
        e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (dx || dy) {
        e.preventDefault();
        const before = subtree();
        const after = before.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy }));
        store.change(before, after);
        if (after.length === 1) reveal(after[0]!);
        return;
      }
    }
    if (mod && (e.code === "KeyZ" || e.code === "KeyY")) {
      e.preventDefault();
      undo(e.shiftKey || e.code === "KeyY");
      return;
    }
    if (e.key === "Enter" && e.target === canvas && !drag) {
      const first = chosen()[0];
      if (!first) return;
      const next = e.shiftKey
        ? panel.items.find((s) => s.id === first.parent)
        : panel.items.find(
            (s) => s.parent === first.id && !unavailable.has(s.id),
          );
      if (next && !unavailable.has(next.id)) {
        e.preventDefault();
        publish({ selected: [next.id] });
      }
      return;
    }
    if (!mod && !e.altKey && e.code === "KeyF" && writable()) {
      e.preventDefault();
      setTool("frame");
      return;
    }
    if (!mod && e.shiftKey && e.code === "KeyA" && writable()) {
      e.preventDefault();
      autoLayout();
      return;
    }
    if (mod && e.code === "Digit0") {
      e.preventDefault();
      zoom(1);
    }
    if (e.shiftKey && e.code === "Digit1") {
      e.preventDefault();
      fitAll();
    }
    if (mod && e.altKey && e.code === "KeyG") {
      e.preventDefault();
      frameSelection();
      return;
    }
    if (mod && e.code === "KeyG") {
      e.preventDefault();
      organize(e.shiftKey ? "ungroup" : "group");
      return;
    }
    if (mod && e.code === "KeyD") {
      e.preventDefault();
      action("duplicate");
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      action("delete");
    }
  }
  function blur() {
    space = false;
    cancel();
    draw();
  }
  // Safari sends native gesture events instead of Ctrl+wheel for a pinch.
  let pinchStart = 1;
  function pinch(e: Event) {
    e.preventDefault();
    if (e.type === "gesturestart") {
      stop();
      pinchStart = view.zoom;
      return;
    }
    const gesture = e as MouseEvent & { scale: number };
    if (Number.isFinite(gesture.scale))
      zoom(pinchStart * gesture.scale, pos(gesture));
  }
  canvas.addEventListener("gesturestart", pinch);
  canvas.addEventListener("gesturechange", pinch);
  canvas.onpointerdown = down;
  canvas.onpointermove = move;
  canvas.onpointerup = up;
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    release(e);
    if (drag?.id === e.pointerId) cancel();
  };
  canvas.ondblclick = (e) => {
    const item = pick(world(view, pos(e)), e.ctrlKey || e.metaKey, true);
    if (panel.tool !== "select" || !item) return;
    if (item.type === "text" && panel.selected.includes(item.id)) edit(item);
    else publish({ selected: [item.id] });
  };
  canvas.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  window.addEventListener("blur", blur);
  return {
    setTool,
    undo,
    retrySave() {
      if (writable() && panel.save === "error")
        provider.sendStateless("retry-save");
    },
    action,
    fitAll,
    zoom,
    select(id: string, shift: boolean, keyboard = false) {
      setTool("select");
      publish({ selected: selection(id, shift) });
      if (keyboard) {
        const item = panel.items.find((s) => s.id === id);
        if (item) reveal(item);
      }
    },
    locate(id: string) {
      const item = panel.items.find((s) => s.id === id);
      if (!item) return;
      setTool("select");
      stop();
      const p = center();
      setView({
        ...view,
        x: p.x - item.x * view.zoom,
        y: p.y - item.y * view.zoom,
      });
      publish({ selected: selection(id, false) });
    },
    organize,
    layer(id: string, patch: Pick<Shape, "name" | "hidden" | "locked">) {
      const item = panel.items.find((s) => s.id === id);
      if (
        !item ||
        !writable() ||
        drag ||
        input ||
        unavailable.has(item.parent ?? "") ||
        (item.locked && patch.name !== undefined)
      )
        return;
      store.change([item], [{ ...item, ...patch }]);
    },
    dropLayer(id: string, target: string, where: "above" | "below" | "inside") {
      if (
        !writable() ||
        drag ||
        input ||
        unavailable.has(id) ||
        unavailable.has(target)
      )
        return;
      const s = panel.items.find((s) => s.id === id),
        t = panel.items.find((s) => s.id === target);
      if (
        !s ||
        !t ||
        descendants(panel.items, [id]).includes(t) ||
        (where === "inside" && !container(t))
      )
        return;
      const parent = where === "inside" ? target : (t.parent ?? "");
      const siblings = panel.items.filter(
        (x) => (x.parent ?? "") === parent && x !== s,
      );
      const at =
        where === "inside"
          ? siblings.length
          : siblings.indexOf(t) + (where === "above" ? 1 : 0);
      siblings.splice(at, 0, s);
      store.change(
        siblings,
        siblings.map((x, order) =>
          x === s ? { ...x, parent, order } : { ...x, order },
        ),
      );
      publish({ selected: [id] });
    },
    reparent(parent: string) {
      if (!writable() || drag || input) return;
      if (
        parent &&
        (unavailable.has(parent) ||
          !panel.items.some((s) => s.id === parent && container(s)) ||
          subtree().some((s) => s.id === parent))
      )
        return;
      const items = chosen();
      store.change(
        items,
        items.map((s) => ({ ...s, parent })),
      );
      canvas.focus();
    },
    frameSelection,
    autoLayout,
    unframe,
    fitContents() {
      const box = chosen()[0];
      if (!writable() || !box || box.type !== "frame") return;
      const before = subtree();
      store.change(before, [
        fitted(
          box,
          before.filter((s) => s.parent === box.id),
        ),
        ...before.slice(1),
      ]);
    },
    size(w: number, h: number) {
      const box = chosen()[0];
      if (!writable() || !box || !container(box)) return;
      const before = subtree();
      const next = {
        ...box,
        w,
        h,
        ...absolute(box, (w - box.w) / 2, (h - box.h) / 2),
      };
      if (automatic(box)) {
        if (w !== box.w) next.sizingX = "fixed";
        if (h !== box.h) next.sizingY = "fixed";
      }
      store.change(before, resizeTree(before, next), !!automatic(box));
    },
    textStyles() {
      return [...styles].flatMap(([id, v]) =>
        typeof v?.name === "string" && v.value ? [{ id, name: v.name }] : [],
      );
    },
    saveTextStyle(name: string, id = crypto.randomUUID() as string) {
      const s = chosen()[0];
      if (!writable() || drag || input || s?.type !== "text" || !name.trim())
        return;
      const value = styleFrom(s);
      const targets = panel.items.filter(
        (t) =>
          t.type === "text" &&
          !unavailable.has(t.id) &&
          (t.styleId === id || t.id === s.id),
      );
      doc.transact(() => {
        styles.set(id, { name: name.trim().slice(0, 64), value });
        store.change(
          targets,
          targets.map((t) =>
            fitText({ ...t, box: t.box ?? "width", ...value, styleId: id }),
          ),
        );
      });
    },
    applyTextStyle(id: string) {
      if (!writable() || drag || input) return;
      const v = styles.get(id)?.value;
      if (id && !v) return;
      const items = chosen().filter((s) => s.type === "text");
      store.change(
        items,
        items.map((t) =>
          v
            ? fitText({
                ...t,
                box: t.box ?? "width",
                ...styleValues(v),
                styleId: id,
              })
            : { ...t, styleId: "" },
        ),
      );
    },
    replaceFont(from: string, font: string) {
      if (!writable() || drag || input || font === from) return;
      const items = panel.items.filter(
        (s) =>
          s.type === "text" && !unavailable.has(s.id) && usedFonts(s).has(from),
      );
      doc.transact(() => {
        store.change(
          items,
          items.map((s) =>
            (s.font ?? "system") === from
              ? fitText({ ...s, font, size: sizeOf(s), box: s.box ?? "width" })
              : s,
          ),
        );
        for (const s of items) {
          let start = 0;
          for (const run of s.runs ?? []) {
            const end = start + run.insert.length;
            if (run.attributes?.font === from)
              store.format(s, start, end, { font });
            start = end;
          }
        }
        for (const [id, v] of styles)
          if (v?.value?.font === from)
            styles.set(id, { ...v, value: { ...v.value, font } });
      });
    },
    formatRange(s: Shape, start: number, end: number, patch: Character) {
      if (
        !writable() ||
        input ||
        drag ||
        unavailable.has(s.id) ||
        chosen()[0]?.text !== s.text ||
        chosen()[0]?.id !== s.id
      )
        return;
      store.format(s, start, end, patch);
    },
    previewFont(font?: string) {
      if (disposed) return;
      previewFace = font;
      if (font) void loadFont({ font });
      draw();
    },
    scaleText(factor: number) {
      if (
        !writable() ||
        drag ||
        input ||
        factor <= 0 ||
        !Number.isFinite(factor)
      )
        return;
      const items = chosen().filter((t) => t.type === "text");
      doc.transact(() => {
        store.change(
          items,
          items.map((t) => {
            const w = t.w * factor,
              h = t.h * factor;
            return {
              ...t,
              w,
              h,
              ...absolute(t, (w - t.w) / 2, (h - t.h) / 2),
              box: t.box ?? "width",
              size: Math.min(1024, Math.max(1, sizeOf(t) * factor)),
              line:
                t.lineUnit === "px"
                  ? (t.line || sizeOf(t) * 1.5) * factor
                  : t.line,
              tracking:
                t.trackingUnit === "%"
                  ? t.tracking
                  : (t.tracking ?? 0) * factor,
              indent: (t.indent ?? 0) * factor,
              paragraph: (t.paragraph ?? 0) * factor,
            };
          }),
        );
        for (const t of items) {
          let i = 0;
          for (const r of t.runs ?? []) {
            if (r.attributes?.size)
              store.format(t, i, i + r.insert.length, {
                size: Math.min(1024, Math.max(1, r.attributes.size * factor)),
              });
            i += r.insert.length;
          }
        }
      });
    },
    typography(patch: Typography & { w?: number; h?: number }) {
      if (!writable() || drag || input) return;
      const items = chosen().filter((s) => s.type === "text");
      store.change(
        items,
        items.map((s) => {
          const w = patch.w ?? s.w,
            h = patch.h ?? s.h;
          return fitText({
            ...s,
            size: sizeOf(s),
            box: s.box ?? "width",
            ...patch,
            ...absolute(s, (w - s.w) / 2, (h - s.h) / 2),
          });
        }),
      );
    },
    style(patch: Partial<Omit<Shape, "id" | "type" | "parent" | "order">>) {
      if (!writable() || drag || input) return;
      const items = chosen();
      if (items.length === 1 && patch.layout === "none") {
        const before = subtree();
        store.change(
          before,
          [
            {
              ...items[0]!,
              layout: "none",
              sizingX: "fixed",
              sizingY: "fixed",
            },
            ...before.slice(1),
          ],
          true,
        );
        return;
      }
      store.change(
        items,
        items.map((s) => {
          if (patch.font && s.type !== "text") return s;
          if (
            patch.radius !== undefined &&
            !["rect", "image", "frame"].includes(s.type)
          )
            return s;
          return { ...s, ...patch };
        }),
      );
    },
    comment(objectId: string, text: string) {
      if (writable() && panel.items.some((s) => s.id === objectId))
        comments.add(
          objectId,
          username || panel.people.find((p) => p.self)?.name || "게스트",
          text,
        );
    },
    resolve(id: string, value: boolean) {
      if (writable()) comments.resolve(id, value);
    },
    retryImages() {
      publish({ assetError: false });
      assets.retry();
    },
    async upload(file: File, signal: AbortSignal) {
      if (!writable()) throw Error("편집할 수 없습니다.");
      const { id, image } = await assets.upload(file, signal);
      signal.throwIfAborted();
      if (!writable()) throw Error("연결을 확인한 뒤 다시 시도하세요.");
      const scale = Math.min(
        1,
        (canvas.clientWidth * 0.65) / (view.zoom * image.naturalWidth),
        (canvas.clientHeight * 0.65) / (view.zoom * image.naturalHeight),
      );
      const shape = {
        ...create("image", world(view, center())),
        asset: id,
        w: image.naturalWidth * scale,
        h: image.naturalHeight * scale,
      };
      store.add([shape]);
      publish({ tool: "select", selected: [shape.id] });
    },
    async exportFile(format: "PNG" | "SVG", selected: boolean) {
      await readyFonts(panel.items);
      const hidden = flags(panel.items).hidden;
      const items = (selected ? subtree() : panel.items).filter(
        (s) => !hidden.has(s.id),
      );
      const images = await assets.ready(
        items.flatMap((s) => (s.type === "image" && s.asset ? [s.asset] : [])),
      );
      return output(items, images, format);
    },
    color(color: string) {
      if (!writable() || drag) return;
      const group = chosen();
      store.change(
        group,
        group.map((s) => ({ ...s, color })),
      );
    },
    reset() {
      cancel();
      stop();
      setView(origin);
    },
    toggleFailure() {
      publish({ simulate: !panel.simulate });
    },
    retry() {
      if (!draft || panel.status !== "online" || !editable) return;
      const p = draft;
      draft = null;
      store.add([p]);
      publish({ failed: false });
    },
    discard() {
      draft = null;
      publish({ failed: false });
    },
    reconnect() {
      provider.connect();
    },
    destroy() {
      disposed = true;
      unwatch();
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
      stop();
      finishText(false);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", blur);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("gesturestart", pinch);
      canvas.removeEventListener("gesturechange", pinch);
      canvas.ondblclick = null;
      canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerup =
        canvas.onpointercancel =
        canvas.onlostpointercapture =
          null;
      angleBadge.remove();
      assets.destroy();
      peers?.destroy();
      peers = undefined;
      history.destroy();
      provider.destroy();
      doc.destroy();
    },
  };
}
