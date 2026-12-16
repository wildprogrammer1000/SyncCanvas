import { layoutText } from "./typography";
import {
  fontFamily,
  corner,
  handles,
  type Shape,
  type Point,
  type View,
} from "./geometry";
export function paint(
  ctx: CanvasRenderingContext2D,
  s: Shape,
  z: number,
  selected: boolean,
  controls: boolean,
  image?: HTMLImageElement,
  outlineOnly = false,
) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.fillStyle = ctx.strokeStyle = s.color;
  const x = -s.w / 2,
    y = -s.h / 2;
  ctx.save();
  if (s.opacity !== undefined) ctx.globalAlpha *= s.opacity;
  if (!outlineOnly && s.type === "image" && s.radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, s.w, s.h, corner(s));
    ctx.clip();
  }
  if (!outlineOnly)
    switch (s.type) {
      case "image":
        if (image) ctx.drawImage(image, x, y, s.w, s.h);
        else {
          ctx.fillStyle = "#edeafb";
          ctx.fillRect(x, y, s.w, s.h);
          ctx.fillStyle = "#5147a5";
          ctx.fillText("이미지", x + 4, 0, s.w);
        }
        break;
      case "frame":
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x, y, s.w, s.h, corner(s));
        if (s.fill) {
          ctx.fillStyle = s.fill;
          ctx.fill();
        }
        if (s.stroke !== false) ctx.stroke();
        break;
      case "rect":
        if (s.radius) {
          ctx.beginPath();
          ctx.roundRect(x, y, s.w, s.h, corner(s));
          ctx.fill();
        } else ctx.fillRect(x, y, s.w, s.h);
        break;
      case "circle":
        ctx.beginPath();
        ctx.ellipse(0, 0, -x, -y, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "line":
        ctx.beginPath();
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.moveTo(x, 0);
        ctx.lineTo(-x, 0);
        ctx.stroke();
        break;
      case "text": {
        if (s.size) {
          const layout = layoutText(s);
          if (s.crop) {
            ctx.beginPath();
            ctx.rect(x, y, s.w, s.h);
            ctx.clip();
          }
          ctx.textBaseline = "alphabetic";
          for (const p of layout.pieces) {
            ctx.fillStyle = p.color;
            ctx.font = p.font;
            ctx.fontKerning = p.kerning;
            ctx.letterSpacing = p.spacing + "px";
            ctx.fillText(p.text, x + p.x, y + p.y);
            if (p.decoration !== "none" || p.link)
              ctx.fillRect(
                x + p.x,
                y +
                  p.y +
                  p.size * (p.decoration === "line-through" ? -0.3 : 0.1),
                p.w,
                p.size / 16,
              );
          }
          break;
        }
        const lines = s.text.split("\n"),
          line = s.h / lines.length;
        ctx.font = line * 0.76 + "px " + fontFamily(s);
        ctx.textBaseline = "middle";
        lines.forEach((text, i) =>
          ctx.fillText(text, x, y + (i + 0.5) * line, s.w),
        );
        break;
      }
    }
  ctx.restore();
  if (selected) {
    ctx.lineWidth = 1.5 / z;
    ctx.strokeStyle = "#4633da";
    ctx.strokeRect(x, y, s.w, s.h);
    if (controls) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(0, y - 26 / z);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (selected && controls) {
    ctx.lineWidth = 1.5 / z;
    ctx.strokeStyle = "#4633da";
    ctx.fillStyle = "white";
    for (const h of handles(s, z)) {
      ctx.beginPath();
      if (!h.u) ctx.arc(h.x, h.y, 5 / z, 0, Math.PI * 2);
      else ctx.rect(h.x - 4 / z, h.y - 4 / z, 8 / z, 8 / z);
      ctx.fill();
      ctx.stroke();
    }
  }
}
export function prepare(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  v: View,
) {
  const d = devicePixelRatio || 1;
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(d * v.zoom, 0, 0, d * v.zoom, d * v.x, d * v.y);
  canvas.style.backgroundPosition = v.x + "px " + v.y + "px";
  const step = 20 * v.zoom * 2 ** Math.ceil(Math.log2(0.7 / v.zoom));
  canvas.style.backgroundSize = step + "px " + step + "px";
}
export function marquee(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  z: number,
) {
  ctx.lineWidth = 1 / z;
  ctx.fillStyle = "#6455e91a";
  ctx.strokeStyle = "#6455e9";
  ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
}
