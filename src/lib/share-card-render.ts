import {
  SHARE_FONTS,
  SHARE_FORMATS,
  SHARE_PALETTES,
  type ShareFontKey,
  type ShareFormat,
  type SharePaletteKey,
} from "@/lib/share-card-themes";
import {
  drawShareCardFooter,
  layoutShareCardFooter,
  wrapShareCardText,
} from "@/lib/share-card-layout";

export type ShareCardInput = {
  /** Small caps label at the top, e.g. "A THING" or "MYQUOTE". */
  label: string;
  /** The main text of the card. */
  text: string;
  /** Attribution line, e.g. "@arda" or "anonymous". */
  byline: string;
  /** Optional secondary line under the byline, e.g. "12 votes · 80% Same". */
  meta?: string;
  /** Short host shown bottom-right, e.g. "samething.app". */
  site: string;
  paletteKey: SharePaletteKey;
  fontKey: ShareFontKey;
  format: ShareFormat;
};

const UI_FONT = `"DM Sans", Arial, sans-serif`;
const MARGIN_X = 96;
const CLOSE_QUOTE = "\u201D";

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

/**
 * Draws a simple share card: one label, the text, a quiet footer.
 * No frames, halos or ornaments — the words carry the card.
 */
export function drawShareCard(canvas: HTMLCanvasElement, input: ShareCardInput) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const palette = SHARE_PALETTES[input.paletteKey];
  const font = SHARE_FONTS[input.fontKey];
  const { width, height } = shareCardSize(input.format);
  const isStory = input.format === "story";
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";

  const background = ctx.createLinearGradient(0, 0, width * 0.6, height);
  background.addColorStop(0, palette.start);
  background.addColorStop(0.55, palette.middle);
  background.addColorStop(1, palette.end);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  // Story UIs cover the top and bottom of the frame, so keep copy inside a safe zone.
  const safeTop = isStory ? 250 : 130;
  const safeBottom = isStory ? 270 : 130;
  const contentWidth = width - MARGIN_X * 2;

  // Label
  const labelBaseline = safeTop + 24;
  ctx.fillStyle = palette.accent;
  ctx.font = `600 26px ${UI_FONT}`;
  ctx.fillText(input.label.toUpperCase(), MARGIN_X, labelBaseline);
  ctx.fillRect(MARGIN_X, labelBaseline + 22, 56, 3);

  // Footer, laid out from the bottom up
  const brandBaseline = height - safeBottom;
  const footerDividerY = brandBaseline - 58;
  const footerRows = [
    { text: input.byline, font: `600 32px ${UI_FONT}`, color: palette.ink },
    ...(input.meta
      ? [{ text: input.meta, font: `400 26px ${UI_FONT}`, color: palette.muted }]
      : []),
  ];
  const footer = layoutShareCardFooter(ctx, footerRows, {
    left: MARGIN_X,
    maxWidth: contentWidth,
    bottom: footerDividerY - 40,
    rowGap: 14,
    minDividerY: labelBaseline + 260,
  });

  // Main text, fitted into the space between label and footer
  const areaTop = labelBaseline + 90;
  const areaBottom = footer.dividerY - 56;
  const areaHeight = Math.max(200, areaBottom - areaTop);
  const markHeight = 96;
  const maxSize = Math.round((isStory ? 70 : 62) * font.scale);
  const minSize = Math.round((isStory ? 34 : 30) * font.scale);
  let size = maxSize;
  let lines: string[] = [];
  let lineGap = size * font.lineHeight;
  let textHeight = Number.POSITIVE_INFINITY;
  const available = areaHeight - markHeight;
  while (size >= minSize) {
    ctx.font = mainFont(input.fontKey, size);
    // The closing mark is glued to the last word so it wraps together with it.
    lines = wrapShareCardText(ctx, `${input.text.trim()}${CLOSE_QUOTE}`, contentWidth);
    lineGap = size * font.lineHeight;
    textHeight = (lines.length - 1) * lineGap + size;
    if (textHeight <= available) break;
    size -= 2;
  }
  if (textHeight > available) {
    size = Math.max(size, minSize);
    ctx.font = mainFont(input.fontKey, size);
    lineGap = size * font.lineHeight;
    const maxLines = Math.max(1, Math.floor((available - size) / lineGap) + 1);
    lines = lines.slice(0, maxLines);
    const lastIndex = lines.length - 1;
    let lastLine = (lines[lastIndex] ?? "").replace(/\u201D$/, "");
    while (
      lastLine.length > 1 &&
      ctx.measureText(`${lastLine}…${CLOSE_QUOTE}`).width > contentWidth
    ) {
      lastLine = lastLine.slice(0, -1);
    }
    lines[lastIndex] = `${lastLine}…${CLOSE_QUOTE}`;
    textHeight = (lines.length - 1) * lineGap + size;
  }
  const blockHeight = markHeight + textHeight;
  const blockTop = areaTop + Math.max(0, (areaHeight - blockHeight) / 2);

  // Opening quote mark in the accent colour
  ctx.fillStyle = palette.accent;
  ctx.font = `italic 400 150px "Instrument Serif", Georgia, serif`;
  ctx.fillText("“", MARGIN_X - 6, blockTop + 100);

  ctx.fillStyle = palette.ink;
  ctx.font = mainFont(input.fontKey, size);
  const firstBaseline = blockTop + markHeight + size * 0.82;
  lines.forEach((line, index) => {
    const y = firstBaseline + index * lineGap;
    if (index === lines.length - 1 && line.endsWith(CLOSE_QUOTE)) {
      // Closing quote mark in the accent colour, mirroring the opening one
      const body = line.slice(0, -CLOSE_QUOTE.length);
      ctx.fillStyle = palette.ink;
      ctx.fillText(body, MARGIN_X, y);
      const bodyWidth = ctx.measureText(body).width;
      ctx.fillStyle = palette.accent;
      ctx.fillText(CLOSE_QUOTE, MARGIN_X + bodyWidth, y);
      ctx.fillStyle = palette.ink;
    } else {
      ctx.fillText(line, MARGIN_X, y);
    }
  });

  // Footer
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, footerDividerY);
  ctx.lineTo(width - MARGIN_X, footerDividerY);
  ctx.stroke();
  drawShareCardFooter(ctx, footer, MARGIN_X);

  ctx.fillStyle = palette.accent;
  ctx.font = `600 30px ${UI_FONT}`;
  ctx.fillText("SameThing.", MARGIN_X, brandBaseline);
  ctx.fillStyle = palette.muted;
  ctx.font = `400 22px ${UI_FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(input.site, width - MARGIN_X, brandBaseline);
  ctx.textAlign = "start";
}
