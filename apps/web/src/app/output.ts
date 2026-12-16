import { layoutText } from "./typography";
import { readyFonts } from "./webfonts";
import { applyMask, masks } from "./clipping";
import { flags, withOpacity } from "./frames";
import { absolute, fontFamily, corner, bounds, type Shape } from "./geometry";
import { paint } from "./drawing";
const ns = "http://www.w3.org/2000/svg";
function node(tag: string, attrs: Record<string, number | string>) {
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}
export async function output(
  items: Shape[],
  images: Map<string, HTMLImageElement>,
  format: "PNG" | "SVG",
) {
  await readyFonts(items);
  const { hidden } = flags(items);
  items = items.filter((s) => !hidden.has(s.id));
  const chain = masks(items);
  if (!items.length) throw Error("내보낼 객체가 없습니다.");
  const parents = new Map<string, number>();
  items = items.map((s) => withOpacity(s, parents));
  const { l, r, t, b } = bounds(
      items
        .filter((s) => chain(s).next().done)
        .map((s) => {
          if (s.type !== "text" || !s.size || s.crop || s.box !== "fixed")
            return s;
          const layout = layoutText(s),
            w = Math.max(s.w, layout.w),
            h = Math.max(s.h, layout.h);
          return {
            ...s,
            w,
            h,
            ...absolute(
              s,
              (w - s.w) / 2,
              (h - s.h) *
                (s.valign === "bottom"
                  ? -0.5
                  : s.valign === "middle"
                    ? 0
                    : 0.5),
            ),
          };
        }),
    ),
    pad = 16,
    x = Math.floor(l) - pad,
    y = Math.floor(t) - pad,
    width = Math.ceil(r) - x + pad,
    height = Math.ceil(b) - y + pad;
  if (!Number.isFinite(width + height)) throw Error("영역 크기를 확인하세요.");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  if (format === "PNG") {
    if (width > 16384 || height > 16384 || width * height > 32000000)
      throw Error(
        "PNG 크기 한도를 초과했습니다. 더 작은 영역이나 SVG를 선택하세요.",
      );
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    ctx.translate(-x, -y);
    for (const s of items) {
      ctx.save();
      applyMask(ctx, chain(s));
      paint(ctx, s, 1, false, false, images.get(s.asset ?? ""));
      ctx.restore();
    }
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) =>
        blob ? resolve(blob) : reject(Error("PNG 생성 실패")),
      ),
    );
  }
  const svg = node("svg", {
    width,
    height,
    viewBox: [x, y, width, height].join(" "),
  });
  svg.append(node("rect", { x, y, width, height, fill: "white" }));
  const clips = new Map<string, string>();
  for (const s of items) {
    const group = node("g", {
      opacity: s.opacity ?? 1,
      transform:
        "translate(" +
        s.x +
        " " +
        s.y +
        ") rotate(" +
        (s.angle * 180) / Math.PI +
        ")",
    });
    const rect = { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h };
    const fill = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : "#24243c";
    switch (s.type) {
      case "frame":
        group.append(
          node("rect", {
            ...rect,
            rx: corner(s),
            fill: s.fill || "none",
            stroke: s.stroke === false ? "none" : fill,
            "stroke-width": 1.5,
          }),
        );
        break;
      case "rect":
        group.append(node("rect", { ...rect, rx: corner(s), fill }));
        break;
      case "circle":
        group.append(node("ellipse", { rx: s.w / 2, ry: s.h / 2, fill }));
        break;
      case "line":
        group.append(
          node("line", {
            x1: rect.x,
            x2: s.w / 2,
            stroke: fill,
            "stroke-width": 3,
            "stroke-linecap": "round",
          }),
        );
        break;
      case "image":
        if (s.radius) {
          const id = "clip-" + svg.childElementCount;
          const clip = node("clipPath", { id });
          clip.append(node("rect", { ...rect, rx: corner(s) }));
          svg.append(clip);
          group.setAttribute("clip-path", "url(#" + id + ")");
        }
        group.append(
          node("image", {
            ...rect,
            preserveAspectRatio: "none",
            href: images.get(s.asset!)!.src,
          }),
        );
        break;
      case "text": {
        if (s.size) {
          if (s.crop) {
            const id = "text-" + svg.childElementCount;
            const clip = node("clipPath", { id });
            clip.append(node("rect", rect));
            svg.append(clip);
            group.setAttribute("clip-path", "url(#" + id + ")");
          }
          for (const p of layoutText(s).pieces) {
            const el = node("text", {
              x: rect.x + p.x,
              y: rect.y + p.y,
              fill: p.color,
              "font-size": p.size,
              "font-family": p.family,
              "font-weight": p.weight,
              "font-style": p.italic ? "italic" : "normal",
              "font-kerning": p.kerning,
              "letter-spacing": p.spacing,
              "text-decoration":
                p.link && p.decoration === "none" ? "underline" : p.decoration,
              style: "white-space:pre",
            });
            el.textContent = p.text;
            if (p.link) {
              const a = node("a", { href: p.link });
              a.append(el);
              group.append(a);
            } else group.append(el);
          }
          break;
        }
        const lines = s.text.split("\n"),
          lh = s.h / lines.length;
        ctx.font = lh * 0.76 + "px " + fontFamily(s);
        // SVG's central baseline differs from Canvas "middle" for Korean fonts.
        ctx.textBaseline = "alphabetic";
        const alphabetic = ctx.measureText("가A").actualBoundingBoxAscent;
        ctx.textBaseline = "middle";
        const dy = alphabetic - ctx.measureText("가A").actualBoundingBoxAscent;
        lines.forEach((line, i) => {
          const el = node("text", {
            x: rect.x,
            y: rect.y + (i + 0.5) * lh,
            fill,
            "font-size": lh * 0.76,
            "font-family": fontFamily(s),
            dy,
            style: "white-space:pre",
          });
          if (ctx.measureText(line).width > s.w) {
            el.setAttribute("textLength", String(s.w));
            el.setAttribute("lengthAdjust", "spacingAndGlyphs");
          }
          el.textContent = line;
          group.append(el);
        });
      }
    }
    let branch = group;
    for (const mask of chain(s)) {
      let id = clips.get(mask.id);
      if (!id) {
        id = "frame-" + clips.size;
        clips.set(mask.id, id);
        const clip = node("clipPath", { id });
        clip.append(
          node("rect", {
            x: -mask.w / 2,
            y: -mask.h / 2,
            width: mask.w,
            height: mask.h,
            rx: corner(mask),
            transform:
              "translate(" +
              mask.x +
              " " +
              mask.y +
              ") rotate(" +
              (mask.angle * 180) / Math.PI +
              ")",
          }),
        );
        svg.append(clip);
      }
      const wrapper = node("g", { "clip-path": "url(#" + id + ")" });
      wrapper.append(branch);
      branch = wrapper;
    }
    svg.append(branch);
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml;charset=utf-8",
  });
}
