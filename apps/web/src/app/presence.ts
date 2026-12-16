import type { HocuspocusProvider } from "@hocuspocus/provider";
import { screen, world, type Point, type View, type Shape } from "./geometry";

export type Person = { id: number; name: string; color: string; self: boolean };
type Peer = {
  cursor: HTMLDivElement;
  label: HTMLSpanElement;
  boxes: Map<string, HTMLDivElement>;
  point?: Point;
};
const palette = [
  "#6542d7",
  "#007c70",
  "#bd3265",
  "#2462c2",
  "#bc5014",
  "#85409e",
];
export function presence(
  canvas: HTMLCanvasElement,
  provider: HocuspocusProvider,
  username: string | undefined,
  notify: (people: Person[]) => void,
) {
  const awareness = provider.awareness!;
  const self = awareness.clientID;
  const layer = document.createElement("div");
  layer.className = "presence";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  const peers = new Map<number, Peer>();
  let view: View,
    items = new Map<string, Shape>(),
    lastList = "",
    lastSelection = "",
    pointer: Point | null = null;
  let timer = 0,
    idle = 0;
  function newPeer(): Peer {
    const cursor = document.createElement("div"),
      label = document.createElement("span");
    cursor.className = "peer-cursor";
    cursor.hidden = true;
    cursor.appendChild(label);
    layer.appendChild(cursor);
    return { cursor, label, boxes: new Map() };
  }
  function place(peer: Peer) {
    if (!view) return;
    if (peer.point) {
      const p = screen(view, peer.point);
      peer.cursor.style.transform = "translate(" + p.x + "px," + p.y + "px)";
      peer.cursor.classList.toggle("flip", p.x > canvas.clientWidth - 150);
      peer.cursor.classList.toggle("above", p.y > canvas.clientHeight - 50);
    }
    for (const [id, box] of peer.boxes) {
      const s = items.get(id);
      box.hidden = !s;
      if (!s) continue;
      const p = screen(view, s);
      Object.assign(box.style, {
        width: s.w * view.zoom + 8 + "px",
        height: s.h * view.zoom + 8 + "px",
        transform:
          "translate(" +
          p.x +
          "px," +
          p.y +
          "px) translate(-50%,-50%) rotate(" +
          s.angle +
          "rad)",
      });
    }
  }
  function sync() {
    const people: Person[] = [],
      used = new Set<string>(),
      live = new Set<number>();
    for (const [id, state] of [...awareness.getStates()].sort(
      ([a], [b]) => a - b,
    )) {
      if (typeof state.name !== "string") continue;
      const name = state.name.slice(0, 32);
      let color = palette[id % palette.length]!;
      if (used.has(color))
        color =
          palette.find((c) => !used.has(c)) ??
          "hsl(" + ((id * 137) % 360) + " 65% 38%)";
      used.add(color);
      live.add(id);
      people.push({ id, name, color, self: id === self });
      if (id === self) continue;
      const peer = peers.get(id) ?? newPeer();
      peers.set(id, peer);
      peer.cursor.style.color = color;
      peer.label.textContent = name;
      peer.cursor.style.setProperty("--peer", color);
      const p = state.cursor;
      peer.point =
        p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : undefined;
      peer.cursor.hidden = !peer.point;
      const selected = new Set<string>(
        Array.isArray(state.selected)
          ? state.selected.filter((v: unknown) => typeof v === "string")
          : [],
      );
      for (const [key, box] of peer.boxes)
        if (!selected.has(key)) {
          box.remove();
          peer.boxes.delete(key);
        }
      for (const key of selected) {
        let box = peer.boxes.get(key);
        if (!box) {
          box = document.createElement("div");
          box.className = "peer-selection";
          layer.prepend(box);
          peer.boxes.set(key, box);
        }
        box.style.borderColor = color;
      }
      place(peer);
    }
    for (const [id, peer] of peers)
      if (!live.has(id)) {
        peer.cursor.remove();
        for (const box of peer.boxes.values()) box.remove();
        peers.delete(id);
      }
    const list = JSON.stringify(people);
    if (lastList !== list) {
      lastList = list;
      notify(people);
    }
  }
  function hide() {
    pointer = null;
    clearTimeout(timer);
    timer = 0;
    clearTimeout(idle);
    if (awareness.getLocalState()?.cursor)
      awareness.setLocalStateField("cursor", null);
  }
  function schedule() {
    if (!timer && pointer)
      timer = window.setTimeout(() => {
        timer = 0;
        if (pointer && view)
          awareness.setLocalStateField("cursor", world(view, pointer));
      }, 40);
  }
  function move(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    schedule();
    clearTimeout(idle);
    idle = window.setTimeout(hide, 8000);
  }
  awareness.on("change", sync);
  awareness.setLocalState({
    name: username || "게스트 " + String(self).slice(-4),
    cursor: null,
    selected: [],
  });
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", hide);
  window.addEventListener("blur", hide);
  let lastItems: Shape[] | undefined;
  return {
    render(next: View, shapes: Shape[], selected: string[]) {
      if (view !== next) schedule();
      view = next;
      if (lastItems !== shapes) {
        items = new Map(shapes.map((s) => [s.id, s]));
        lastItems = shapes;
      }
      const key = JSON.stringify(selected);
      if (key !== lastSelection) {
        lastSelection = key;
        awareness.setLocalStateField("selected", selected);
      }
      peers.forEach(place);
    },
    destroy() {
      clearTimeout(timer);
      clearTimeout(idle);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      awareness.off("change", sync);
      layer.remove();
    },
  };
}
