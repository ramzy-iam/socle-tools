import type { ComponentType } from 'react'
import type { ToolId } from '@/lib/catalog'
import { MergePdfPage } from './merge-pdf/page'
import { SplitPdfPage } from './split-pdf/page'
import { CompressPdfPage } from './compress-pdf/page'
import { PdfImagesPage } from './pdf-images/page'
import { ImagesPdfPage } from './images-pdf/page'
import { ConvertImagesPage } from './convert-images/page'
import { CompressImagesPage } from './compress-images/page'
import { ResizeImagesPage } from './resize-images/page'
import { ConvertVideoPage } from './convert-video/page'
import { CompressVideoPage } from './compress-video/page'
import { ExtractAudioPage } from './extract-audio/page'
import { ConvertAudioPage } from './convert-audio/page'
import { DownloadVideoPage } from './download-video/page'

export const TOOL_PAGES: Record<ToolId, ComponentType> = {
  'merge-pdf': MergePdfPage,
  'split-pdf': SplitPdfPage,
  'compress-pdf': CompressPdfPage,
  'pdf-images': PdfImagesPage,
  'images-pdf': ImagesPdfPage,
  'convert-images': ConvertImagesPage,
  'compress-images': CompressImagesPage,
  'resize-images': ResizeImagesPage,
  'convert-video': ConvertVideoPage,
  'compress-video': CompressVideoPage,
  'extract-audio': ExtractAudioPage,
  'convert-audio': ConvertAudioPage,
  'download-video': DownloadVideoPage,
}
