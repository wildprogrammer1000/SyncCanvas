import { fonts, type Character, type Shape } from "./geometry";

export const catalog = {
  noto: { file: "NotoSansKR", min: 100, max: 900, korean: true, italic: false },
  myeongjo: {
    file: "NotoSerifKR",
    min: 200,
    max: 900,
    korean: true,
    italic: false,
  },
  code: { file: "RobotoMono", min: 100, max: 700, korean: false, italic: true },
};
export function face(id?: string) {
  return id && Object.hasOwn(catalog, id)
    ? catalog[id as keyof typeof catalog]
    : undefined;
}
export function weight(c: Character) {
  const f = face(c.font);
  return Math.max(
    f?.min ?? 100,
    Math.min(f?.max ?? 900, Number(c.weight) || 400),
  );
}
const files = new Map<
  string,
  { ready: Promise<boolean>; state: string; bits?: Uint8Array }
>();
export let revision = 0;
const watchers = new Set<() => void>();
export function watchFonts(fn: () => void) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}
function key(c: Character) {
  const f = face(c.font);
  return (
    f && "/fonts/" + f.file + (f.italic && c.italic ? "-Italic" : "") + "-v1"
  );
}
export function loadFont(c: Character, retry = false): Promise<boolean> {
  const path = key(c),
    f = face(c.font);
  if (!path || !f || typeof document === "undefined")
    return Promise.resolve(true);
  const old = files.get(path);
  if (old && (!retry || old.state !== "error")) return old.ready;
  const font = new FontFace(
    fonts[c.font as keyof typeof catalog][0],
    'url("' + path + '.woff2")',
    {
      weight: f.min + " " + f.max,
      style: f.italic && c.italic ? "italic" : "normal",
    },
  );
  const item = {
    state: "loading",
    ready: font
      .load()
      .then(
        (loaded) => {
          document.fonts.add(loaded);
          item.state = "ready";
          return true;
        },
        () => {
          item.state = "error";
          return false;
        },
      )
      .finally(() => {
        revision++;
        watchers.forEach((fn) => fn());
      }),
  };
  files.set(path, item);
  void fetch(path + ".bin")
    .then(async (r) => {
      if (r.ok && files.get(path) === item) {
        files.get(path)!.bits = new Uint8Array(await r.arrayBuffer());
        watchers.forEach((fn) => fn());
      }
    })
    .catch(() => {});
  return item.ready;
}
export function fontStatus(c: Character, text: string) {
  if (c.font && !Object.hasOwn(fonts, c.font)) return "미등록 서체: " + c.font;
  const item = files.get(key(c) ?? "");
  if (item?.state === "error") return "불러오기 실패 · 대체 서체 사용";
  if (item?.state === "loading") return "서체 불러오는 중…";
  const bits = item?.bits;
  if (bits)
    for (const ch of text) {
      const n = ch.codePointAt(0)!;
      if (n > 31 && !((bits[n >> 3] ?? 0) & (1 << (n % 8))))
        return "일부 문자에 대체 서체 사용: " + ch;
    }
  return "";
}
export function readyFonts(items: Shape[]) {
  const used = new Map<string, Character>();
  for (const s of items)
    if (s.type === "text") {
      used.set(key(s) ?? "", s);
      for (const run of s.runs ?? []) {
        const c = { ...s, ...run.attributes };
        used.set(key(c) ?? "", c);
      }
    }
  if (used.size) used.set("default", { font: "noto" });
  return Promise.all([...used.values()].map((c) => loadFont(c)));
}
