"use client"

import { useState } from "react"
import { SourcePopup } from "./source-popup"

interface DocumentChunk {
  chunk_id: string
  content: string
  page_number?: number | null
  source_file: string
  content_type: string
  distance?: number
  similarity_score?: number
  file_year?: number
  visualization_data?: {
    bbox?: {
      l: number
      t: number
      r: number
      b: number
    }
    confidence?: number
    element_class?: string
    element_id?: number
    area?: number
    absolute_coordinates?: {
      x1: number
      y1: number
      x2: number
      y2: number
    }
    image_size?: {
      width: number
      height: number
    }
    css_properties?: {
      left: string
      top: string
      width: string
      height: string
      borderColor: string
      backgroundColor: string
      position: string
      border: string
      pointerEvents: string
      zIndex: string
    }
  }
}

interface VisualizationData {
  [filename: string]: {
    page_images: {
      [pageKey: string]: string | {
        presigned_url?: string
        s3_url?: string
        page_number?: number
        image_size?: {
          width: number
          height: number
        }
      }
    }
    chunk_highlights: {
      [chunkId: string]: {
        bbox: {
          l: number
          t: number
          r: number
          b: number
        }
        css_properties: {
          left: string
          top: string
          width: string
          height: string
          borderColor: string
          backgroundColor: string
          position: string
          border: string
          pointerEvents: string
          zIndex: string
        }
        page_number: number
        source_file: string
        confidence: number
        element_class: string
        element_id: number
        area: number
        absolute_coordinates: any
        image_size: {
          width: number
          height: number
        }
      }
    }
  }
}

interface NumberedSourcesProps {
  chunks: DocumentChunk[]
  visualizationData?: VisualizationData | null
  sourcesUsed?: number
  totalSourcesAvailable?: number
}

export function NumberedSources({ chunks, visualizationData, sourcesUsed, totalSourcesAvailable }: NumberedSourcesProps) {
  const [selectedChunk, setSelectedChunk] = useState<DocumentChunk | null>(null)
  const [isPopupOpen, setIsPopupOpen] = useState(false)

  const handleSourceClick = (chunk: DocumentChunk) => {
    setSelectedChunk(chunk)
    setIsPopupOpen(true)
  }

  const handleClosePopup = () => {
    setIsPopupOpen(false)
    setSelectedChunk(null)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-medium text-gray-700">
          Sources: {sourcesUsed && totalSourcesAvailable ? `${sourcesUsed} of ${totalSourcesAvailable} used` : chunks.length}
        </h4>
        <div className="flex gap-2">
          {chunks.map((chunk, index) => {
            const isPDFFile = chunk.source_file.toLowerCase().endsWith('.pdf')
            const isPPTFile = chunk.source_file.toLowerCase().endsWith('.ppt') || chunk.source_file.toLowerCase().endsWith('.pptx')
            const isDOCFile = chunk.source_file.toLowerCase().endsWith('.doc') || chunk.source_file.toLowerCase().endsWith('.docx')
            const hasVisualization = visualizationData && chunk.source_file in visualizationData
            
            return (
              <button
                key={chunk.chunk_id}
                onClick={() => handleSourceClick(chunk)}
                className={`w-8 h-8 rounded-full transition-colors flex items-center justify-center text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                  (isPDFFile || isPPTFile || isDOCFile) && hasVisualization
                    ? 'bg-green-200 hover:bg-green-300 text-green-800 hover:text-green-900'
                    : 'bg-gray-200 hover:bg-gray-300 text-gray-700 hover:text-gray-900'
                }`}
                title={`Source ${index + 1}: ${chunk.source_file}${chunk.page_number ? ` (Page ${chunk.page_number})` : ''}${(isPDFFile || isPPTFile || isDOCFile) && hasVisualization ? ' (Visualization Available)' : ''}`}
              >
                {index + 1}
              </button>
            )
          })}
        </div>
      </div>

      <SourcePopup
        isOpen={isPopupOpen}
        onClose={handleClosePopup}
        chunk={selectedChunk}
        visualizationData={visualizationData}
      />
    </div>
  )
} 