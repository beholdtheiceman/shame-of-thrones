/** A piece of pixel art, drawn at a whole multiple of its native size so its
 * edges stay hard. Decorative by default; pass `alt` when it carries meaning. */
export function PixelImg({
  src,
  w,
  h,
  scale = 2,
  alt = "",
  className = "",
}: {
  src: string;
  w: number;
  h: number;
  scale?: number;
  alt?: string;
  className?: string;
}) {
  return (
    // Tiny local PNGs: next/image would resample them and blur the pixels.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={w * scale}
      height={h * scale}
      draggable={false}
      className={`shrink-0 [image-rendering:pixelated] ${className}`}
    />
  );
}
