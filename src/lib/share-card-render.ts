import {
  SHARE_FONTS,
  SHARE_FORMATS,
  SHARE_PALETTES,
  type ShareFontKey,
  type ShareFormat,
  type SharePaletteKey,
} from "@/lib/share-card-themes";
import { wrapShareCardText } from "@/lib/share-card-layout";

export type ShareCardInput = {
  kind: "thing" | "quote";
  /** Short label, e.g. "MyThing." or "A Quote, shared". */
  label: string;
  /** The main text of the card. */
  text: string;
  /** Attribution line, e.g. "@arda" or "anonymous". */
  byline: string;
  /** Optional secondary line under the byline, e.g. "12 votes · 80% Same". */
  meta?: string;
  /** Things only: share of "Same" votes (0-100). Omit when hidden or unvoted. */
  samePercent?: number;
  /** Short host shown bottom-right, e.g. "samething.app". */
  site: string;
  paletteKey: SharePaletteKey;
  fontKey: ShareFontKey;
  format: ShareFormat;
};

const UI_FONT = `"DM Sans", Arial, sans-serif`;
const MARGIN_X = 96;
const SERIF = `"Instrument Serif", Georgia, serif`;

export function shareCardSize(format: ShareFormat) {
  const found = SHARE_FORMATS.find((option) => option.key === format) ?? SHARE_FORMATS[0];
  return { width: found.width, height: found.height };
}

/**
 * Canvas only uses a web font once it is loaded. This asks the browser to load
 * the chosen face (and the UI face) for the exact text, never blocking for long.
 */
export async function ensureShareFonts(fontKey: ShareFontKey, text: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) return;
  const font = SHARE_FONTS[fontKey];
  const sample = text.slice(0, 400) || "Aa";
  const requests = [
    document.fonts.load(`${font.style} ${font.weight} 48px ${font.family}`, sample),
    document.fonts.load(`600 30px ${UI_FONT}`, sample),
    document.fonts.load(`400 26px ${UI_FONT}`, sample),
  ];
  await Promise.race([
    Promise.allSettled(requests),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
}

function mainFont(fontKey: ShareFontKey, size: number) {
  const font = SHARE_FONTS[fontKey];
  return `${font.style} ${font.weight} ${size}px ${font.family}`;
}

/** Cuts a single line to fit, ending in an ellipsis. Uses the current ctx.font. */
function fitLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** The SameThing mark, "(• •)", drawn in a circle so it stays sharp at any size. */
function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = "#f4efe6";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = "#1c1b1b";
  ctx.lineWidth = r * 0.15;
  for (const center of [Math.PI, 0]) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.66, center - 0.77, center + 0.77);
    ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.3, y, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Picks the largest type size at which the text fits, trimming only at the smallest. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontKey: ShareFontKey,
  box: { width: number; height: number; max: number },
) {
  const font = SHARE_FONTS[fontKey];
  const min = Math.round(34 * font.scale);
  let size = Math.round(box.max * font.scale);
  for (;;) {
    ctx.font = mainFont(fontKey, size);
    let lines = wrapShareCardText(ctx, text, box.width);
    const gap = size * Math.min(font.lineHeight, size > 80 ? 1.18 : font.lineHeight);
    const maxLines = Math.max(1, Math.floor((box.height - size) / gap) + 1);
    if (lines.length <= maxLines || size <= min) {
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        lines[maxLines - 1] = fitLine(ctx, `${lines[maxLines - 1]}…`, box.width);
      }
      return { size, gap, lines, height: (lines.length - 1) * gap + size };
    }
    size -= 2;
  }
}

/**
 * Two layouts. A Thing reads like a post: who, what, and how many felt the same.
 * A Quote is centred, like an epigraph, with the name signed underneath.
 */
export function drawShareCard(canvas: HTMLCanvasElement, input: ShareCardInput) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const palette = SHARE_PALETTES[input.paletteKey];
  const { width, height } = shareCardSize(input.format);
  const isStory = input.format === "story";
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const background = ctx.createLinearGradient(0, 0, width * 0.6, height);
  background.addColorStop(0, palette.start);
  background.addColorStop(0.55, palette.middle);
  background.addColorStop(1, palette.end);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  // Story UIs cover the top and bottom of the frame, so keep copy inside a safe zone.
  const top = isStory ? 230 : 96;
  const bottom = height - (isStory ? 250 : 96);
  const contentWidth = width - MARGIN_X * 2;
  const text = input.text.trim();

  // Brand row, shared by both layouts
  drawMark(ctx, MARGIN_X + 30, bottom - 30, 30);
  ctx.fillStyle = palette.ink;
  ctx.font = `400 46px ${SERIF}`;
  ctx.fillText("SameThing.", MARGIN_X + 78, bottom - 15);
  ctx.fillStyle = palette.muted;
  ctx.font = `400 26px ${UI_FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(fitLine(ctx, input.site, 420), width - MARGIN_X, bottom - 20);
  ctx.textAlign = "left";
  const footerTop = bottom - 60;

  if (input.kind === "quote") {
    const center = width / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = palette.muted;
    ctx.font = `500 30px ${UI_FONT}`;
    ctx.fillText(input.label, center, top + 30);

    const areaTop = top + 90;
    const areaBottom = footerTop - 60;
    const markSpace = 150;
    const signSpace = 150;
    const body = fitText(ctx, text, input.fontKey, {
      width: contentWidth,
      height: areaBottom - areaTop - markSpace - signSpace,
      max: isStory ? 128 : 108,
    });
    const blockTop = areaTop + (areaBottom - areaTop - markSpace - body.height - signSpace) / 2;

    ctx.fillStyle = palette.accent;
    ctx.font = `400 260px ${SERIF}`;
    ctx.fillText("“", center, blockTop + 195);
    ctx.fillStyle = palette.ink;
    ctx.font = mainFont(input.fontKey, body.size);
    const first = blockTop + markSpace + body.size * 0.82;
    body.lines.forEach((line, i) => ctx.fillText(line, center, first + i * body.gap));

    const ruleY = blockTop + markSpace + body.height + 70;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(center - 36, ruleY, 72, 3);
    ctx.fillStyle = palette.ink;
    ctx.font = `600 36px ${UI_FONT}`;
    ctx.fillText(fitLine(ctx, input.byline, contentWidth), center, ruleY + 66);
    ctx.textAlign = "left";
    return;
  }

  // Thing: author row
  const initial = (input.byline.split("@")[1]?.[0] ?? input.byline[0] ?? "?").toUpperCase();
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(MARGIN_X + 46, top + 46, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.end;
  ctx.font = `600 40px ${UI_FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(initial, MARGIN_X + 46, top + 60);
  ctx.textAlign = "left";
  ctx.fillStyle = palette.ink;
  ctx.font = `600 38px ${UI_FONT}`;
  ctx.fillText(fitLine(ctx, input.byline, contentWidth - 120), MARGIN_X + 120, top + 40);
  ctx.fillStyle = palette.muted;
  ctx.font = `400 28px ${UI_FONT}`;
  ctx.fillText(input.label, MARGIN_X + 120, top + 82);

  // Thing: result block, only as tall as what there is to show
  const hasBar = input.samePercent !== undefined;
  const statsHeight = hasBar ? 190 : input.meta ? 60 : 0;
  const statsTop = footerTop - 64 - statsHeight;
  if (hasBar) {
    const percent = Math.round(Math.min(100, Math.max(0, input.samePercent ?? 0)));
    ctx.fillStyle = palette.accent;
    ctx.font = `400 128px ${SERIF}`;
    ctx.fillText(`${percent}%`, MARGIN_X, statsTop + 108);
    const percentWidth = ctx.measureText(`${percent}%`).width;
    ctx.fillStyle = palette.ink;
    ctx.font = `500 36px ${UI_FONT}`;
    ctx.fillText("Same", MARGIN_X + percentWidth + 22, statsTop + 106);
    ctx.fillStyle = palette.line;
    ctx.beginPath();
    ctx.roundRect(MARGIN_X, statsTop + 148, contentWidth, 18, 9);
    ctx.fill();
    if (percent > 0) {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.roundRect(MARGIN_X, statsTop + 148, Math.max(18, (contentWidth * percent) / 100), 18, 9);
      ctx.fill();
    }
  }
  if (input.meta) {
    ctx.fillStyle = palette.muted;
    ctx.font = `400 30px ${UI_FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(input.meta, width - MARGIN_X, statsTop + (hasBar ? 106 : 40));
    ctx.textAlign = "left";
  }

  // Thing: the words take all the room that is left
  const areaTop = top + 150;
  const areaHeight = statsTop - 60 - areaTop;
  const body = fitText(ctx, text, input.fontKey, {
    width: contentWidth,
    height: areaHeight,
    max: isStory ? 136 : 116,
  });
  ctx.fillStyle = palette.ink;
  ctx.font = mainFont(input.fontKey, body.size);
  const first = areaTop + (areaHeight - body.height) / 2 + body.size * 0.82;
  body.lines.forEach((line, i) => ctx.fillText(line, MARGIN_X, first + i * body.gap));
}
