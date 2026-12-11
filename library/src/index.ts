export { Structure, BlockIcon, type StructureProps } from "./Structure";
export {
  Block, Fill, Air, Hollow, Stairs, Slab, Pillar, Door, Torch, Strip, Corner, ArchShape, Gradient, GradientStrip,
  type BlockRef, type Edge, type CornerName, type StripProps, type CornerProps, type BlockProps, type FillProps, type HollowProps, type StairsProps,
  type SlabProps, type ArchShapeProps, type ShapeKey, type GradientProps, type GradientStripProps, type GradientMode, type GradientAxis,
  type RadialAxes, type ShapePredicate, type PillarProps, type DoorProps, type TorchProps,
} from "./components";
export { Palette, type PaletteProps } from "./Palette";
export { ColorMatcher, PaletteBuilder, type ColorMatcherProps, type PaletteBuilderProps } from "./ColorTools";
export { BLOCKS, search, lookup, blockKey, type CatalogBlock, type Shape } from "./catalog";
export type { Vec3, Facing } from "./model";
export {
  gradientBlocks, nearestBlocks, suggestPalette, gradientSampler, blockLab, CALM_CONTRAST,
  type GradientPool, type GradientMetric, type GradientSpacing, type FilterOptions, type StripOptions,
  type ColorMatch, type NearestOptions, type PaletteRole, type PaletteSlot, type PaletteOptions, type PaletteSuggestion, type SamplerOptions,
} from "./gradient";
export { buildGrid, type Grid } from "./model";
