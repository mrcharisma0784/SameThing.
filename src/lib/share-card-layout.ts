const splitLongWord = (ctx: CanvasRenderingContext2D, word: string, maxWidth: number) => {
  const pieces: string[] = [];
  let current = "";
  for (const character of word) {
    const next = current + character;
    if (ctx.measureText(next).width > maxWidth && current) {
      pieces.push(current);
      current = character;
    } else {
      current = next;
    }
  }
  if (current) pieces.push(current);
  return pieces;
};

export function wrapShareCardText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const pieces =
      ctx.measureText(word).width > maxWidth ? splitLongWord(ctx, word, maxWidth) : [word];
    for (const piece of pieces) {
      const next = current ? `${current} ${piece}` : piece;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = piece;
      } else {
        current = next;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}
