const WIDTHS = [480, 960, 1440];

export function imageSources(src: string, sizes: string) {
  if (!src.startsWith("/photos/") || !src.endsWith(".jpg")) {
    return { srcSet: undefined, sizes };
  }
  const base = src.slice(0, -4);
  return {
    srcSet: WIDTHS.map((width) => `${base}-${width}.webp ${width}w`).join(", "),
    sizes,
  };
}
