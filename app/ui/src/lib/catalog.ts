import {
  ArrowLeftRight,
  AudioWaveform,
  Download,
  FileImage,
  FileText,
  Film,
  Image,
  Layers,
  Music,
  Scaling,
  Scissors,
  Shrink,
  type LucideIcon,
} from 'lucide-react'
import type { FileKind } from './api/api'

export interface ToolDefinition {
  readonly id: string
  readonly nameKey: string
  readonly descriptionKey: string
  readonly icon: LucideIcon
  readonly accepts: readonly FileKind[]
  /** The engine operation this tool runs, when it exists. */
  readonly operation?: string
  /** The tool works on one file only, so a drop or a pick keeps the first. */
  readonly single?: boolean
}

export interface CategoryDefinition {
  readonly id: string
  readonly nameKey: string
  readonly icon: LucideIcon
  readonly tools: readonly ToolDefinition[]
}

// The 0.1 catalogue, in the order of PLAN §4 and of the prototype.
export const CATEGORIES = [
  {
    id: 'pdf',
    nameKey: 'category-pdf-name',
    icon: FileText,
    tools: [
      {
        id: 'merge-pdf',
        nameKey: 'tool-merge-pdf-name',
        descriptionKey: 'tool-merge-pdf-description',
        icon: Layers,
        accepts: ['pdf'],
        operation: 'pdf_merge',
      },
      {
        id: 'split-pdf',
        nameKey: 'tool-split-pdf-name',
        descriptionKey: 'tool-split-pdf-description',
        icon: Scissors,
        accepts: ['pdf'],
        single: true,
        operation: 'pdf_split',
      },
      {
        id: 'compress-pdf',
        nameKey: 'tool-compress-pdf-name',
        descriptionKey: 'tool-compress-pdf-description',
        icon: Shrink,
        accepts: ['pdf'],
        operation: 'pdf_compress',
      },
      {
        id: 'pdf-images',
        nameKey: 'tool-pdf-images-name',
        descriptionKey: 'tool-pdf-images-description',
        icon: Image,
        accepts: ['pdf'],
        single: true,
        operation: 'pdf_to_images',
      },
      {
        id: 'images-pdf',
        nameKey: 'tool-images-pdf-name',
        descriptionKey: 'tool-images-pdf-description',
        icon: FileImage,
        accepts: ['image'],
        operation: 'images_to_pdf',
      },
    ],
  },
  {
    id: 'images',
    nameKey: 'category-images-name',
    icon: Image,
    tools: [
      {
        id: 'convert-images',
        nameKey: 'tool-convert-images-name',
        descriptionKey: 'tool-convert-images-description',
        icon: ArrowLeftRight,
        accepts: ['image'],
        operation: 'image_convert',
      },
      {
        id: 'compress-images',
        nameKey: 'tool-compress-images-name',
        descriptionKey: 'tool-compress-images-description',
        icon: Shrink,
        accepts: ['image'],
        operation: 'image_compress',
      },
      {
        id: 'resize-images',
        nameKey: 'tool-resize-images-name',
        descriptionKey: 'tool-resize-images-description',
        icon: Scaling,
        accepts: ['image'],
        operation: 'image_resize',
      },
    ],
  },
  {
    id: 'video',
    nameKey: 'category-video-name',
    icon: Film,
    tools: [
      {
        id: 'convert-video',
        nameKey: 'tool-convert-video-name',
        descriptionKey: 'tool-convert-video-description',
        icon: ArrowLeftRight,
        accepts: ['video'],
        operation: 'media_convert',
      },
      {
        id: 'compress-video',
        nameKey: 'tool-compress-video-name',
        descriptionKey: 'tool-compress-video-description',
        icon: Film,
        accepts: ['video'],
        single: true,
        operation: 'video_compress',
      },
      {
        id: 'extract-audio',
        nameKey: 'tool-extract-audio-name',
        descriptionKey: 'tool-extract-audio-description',
        icon: AudioWaveform,
        accepts: ['video'],
        operation: 'media_extract_audio',
      },
      {
        id: 'convert-audio',
        nameKey: 'tool-convert-audio-name',
        descriptionKey: 'tool-convert-audio-description',
        icon: Music,
        accepts: ['audio'],
        operation: 'audio_convert',
      },
      {
        id: 'download-video',
        nameKey: 'tool-download-video-name',
        descriptionKey: 'tool-download-video-description',
        icon: Download,
        accepts: ['other'],
        operation: 'media_download',
      },
    ],
  },
] as const satisfies readonly CategoryDefinition[]

export type CategoryId = (typeof CATEGORIES)[number]['id']

export type ToolId = (typeof CATEGORIES)[number]['tools'][number]['id']

export type CatalogTool = (typeof CATEGORIES)[number]['tools'][number]

export interface ToolEntry {
  readonly category: CategoryDefinition
  readonly tool: CatalogTool
}

export const TOOLS: readonly ToolEntry[] = CATEGORIES.flatMap((category) =>
  category.tools.map((tool) => ({ category, tool })),
)

export function findCategory(id: string): CategoryDefinition | undefined {
  return CATEGORIES.find((category) => category.id === id)
}

export function findTool(id: string): ToolEntry | undefined {
  return TOOLS.find((entry) => entry.tool.id === id)
}

/** The engine operation a screen runs, or undefined when its story has not registered one yet. */
export function operationOf(toolId: string): string | undefined {
  const entry = findTool(toolId)
  return entry && 'operation' in entry.tool ? entry.tool.operation : undefined
}

export function findToolByOperation(operation: string): ToolEntry | undefined {
  return TOOLS.find((entry) => 'operation' in entry.tool && entry.tool.operation === operation)
}

export function toolAccepts(tool: CatalogTool, kind: FileKind): boolean {
  return (tool.accepts as readonly FileKind[]).includes(kind)
}

/** Tools that make their output smaller than its source; the mock and the queue share this list. */
export const COMPRESSING_TOOL_IDS: ReadonlySet<string> = new Set([
  'compress-pdf',
  'compress-images',
  'compress-video',
])

export function isCompressingTool(toolId: string): boolean {
  return COMPRESSING_TOOL_IDS.has(toolId)
}
