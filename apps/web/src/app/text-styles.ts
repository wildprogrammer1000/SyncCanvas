import type { Shape, Typography } from "./geometry";
import { sizeOf } from "./typography";
export function styleValues(s: Typography): Typography {
  return {
    font: typeof s.font === "string" ? s.font : "system",
    size: Number(s.size) || 16,
    weight: Number(s.weight) || 400,
    italic: !!s.italic,
    kerning: s.kerning === "none" ? "none" : "normal",
    lineUnit: s.lineUnit === "%" || s.lineUnit === "px" ? s.lineUnit : "auto",
    line: Number(s.line) || 0,
    tracking: Number(s.tracking) || 0,
    trackingUnit: s.trackingUnit === "%" ? "%" : "px",
    decoration:
      s.decoration === "underline" || s.decoration === "line-through"
        ? s.decoration
        : "none",
    indent: Number(s.indent) || 0,
    paragraph: Number(s.paragraph) || 0,
  };
}
export function styleFrom(s: Shape) {
  return styleValues({ ...s, size: sizeOf(s) });
}
export function usedFonts(s: Shape) {
  const fonts = new Set([s.font ?? "system"]);
  for (const run of s.runs ?? [])
    if (run.attributes?.font) fonts.add(run.attributes.font);
  return fonts;
}
