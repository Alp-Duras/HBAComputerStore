import type { CategorySlug } from '@bha/shared';

/** Line-art category glyphs: the category directory icons and the product image placeholder. */
const PATHS: Record<CategorySlug, string> = {
  // Chip with pins and the pin-1 corner mark.
  cpu: 'M14 14h20v20H14zM18 18h12v12H18zM14 18l4-4M18 10v4M24 10v4M30 10v4M18 34v4M24 34v4M30 34v4M10 18h4M10 24h4M10 30h4M34 18h4M34 24h4M34 30h4',
  // Fan with hub and blades inside a square frame.
  'cpu-cooler':
    'M8 8h32v32H8zM24 20a4 4 0 1 0 0 8a4 4 0 1 0 0-8M24 20c0-6 4-9 8-8M28 24c6 0 9 4 8 8M24 28c0 6-4 9-8 8M20 24c-6 0-9-4-8-8',
  // Board outline with socket, slots and a corner cut.
  motherboard: 'M8 8h32v32H8zM14 14h10v10H14zM28 14h6M28 18h6M28 22h6M14 30h20M14 34h20M8 12l4-4',
  // DIMM stick with chips and the key notch.
  memory: 'M6 18h36v12H6zM10 21h5v6h-5zM18 21h5v6h-5zM26 21h5v6h-5zM34 21h4v6h-4zM22 30v-2h4v2',
  // Drive with platter and spindle.
  'internal-hard-drive':
    'M10 6h28v36H10zM24 14a8 8 0 1 0 0 16a8 8 0 1 0 0-16M24 21a1 1 0 1 0 0 2a1 1 0 1 0 0-2M14 38h4M30 34l-4-8',
  // Graphics card: board, two fans and the bracket.
  'video-card':
    'M6 14h36v18H6zM16 18a5 5 0 1 0 0 10a5 5 0 1 0 0-10M32 18a5 5 0 1 0 0 10a5 5 0 1 0 0-10M10 32v4h20v-4M6 14V10',
  // Power supply: box, fan grille and the socket.
  'power-supply':
    'M6 12h36v24H6zM20 16a8 8 0 1 0 0 16a8 8 0 1 0 0-16M14 24h12M20 18v12M34 18h4v6h-4zM34 28h4',
  // Tower case with front bays and side window.
  case: 'M14 6h20v36H14zM18 10h12M18 14h12M18 18h12M22 36h4M14 38h20',
};

export interface CategoryGlyphProps {
  category: CategorySlug;
  className?: string;
  /** Accessible name; omit for decorative use beside visible text. */
  title?: string;
}

export function CategoryGlyph({ category, className, title }: CategoryGlyphProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d={PATHS[category]} />
    </svg>
  );
}
