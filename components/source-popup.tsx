"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { FileText, X, Calendar, FileIcon, Eye } from "lucide-react"
import { PDFVisualization } from "./pdf-visualization"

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

interface SourcePopupProps {
  isOpen: boolean
  onClose: () => void
  chunk: DocumentChunk | null
  visualizationData?: VisualizationData | null
}

export function SourcePopup({ isOpen, onClose, chunk, visualizationData }: SourcePopupProps) {
  const [showPDFVisualization, setShowPDFVisualization] = useState(false)

  if (!chunk) return null

  const isPDFFile = chunk.source_file.toLowerCase().endsWith('.pdf')
  const isPPTFile = chunk.source_file.toLowerCase().endsWith('.ppt') || chunk.source_file.toLowerCase().endsWith('.pptx')
  const isDOCFile = chunk.source_file.toLowerCase().endsWith('.doc') || chunk.source_file.toLowerCase().endsWith('.docx')
  const hasVisualizationData = visualizationData && chunk.source_file in visualizationData

  const getFileIcon = (fileName: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase()
    switch (extension) {
      case 'pdf':
        return <FileText className="h-4 w-4 text-red-500" />
      case 'xlsx':
      case 'xls':
        return <FileText className="h-4 w-4 text-green-500" />
      case 'docx':
      case 'doc':
        return <FileText className="h-4 w-4 text-blue-500" />
      case 'pptx':
      case 'ppt':
        return <FileText className="h-4 w-4 text-orange-500" />
      default:
        return <FileIcon className="h-4 w-4 text-gray-500" />
    }
  }

  const formatContent = (content: string) => {
    // Simple formatting for better readability
    return content
      .split('\n')
      .map((line, index) => (
        <p key={index} className="mb-2 leading-relaxed">
          {line}
        </p>
      ))
  }

  const handleClose = () => {
    setShowPDFVisualization(false)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogDescription className="sr-only">
            Document chunk details and visualization
          </DialogDescription>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              {getFileIcon(chunk.source_file)}
              <span>{chunk.source_file}</span>
            </DialogTitle>
            <div className="flex items-center gap-2">
              {(isPDFFile || isPPTFile || isDOCFile) && hasVisualizationData && (
                <button
                  onClick={() => setShowPDFVisualization(!showPDFVisualization)}
                  className="flex items-center gap-2 px-3 py-1 text-sm bg-blue-100 hover:bg-blue-200 rounded-md transition-colors"
                >
                  <Eye className="h-4 w-4" />
                  {showPDFVisualization ? "Hide" : "Show"} Visualization
                </button>
              )}
              <button
                onClick={handleClose}
                className="rounded-full p-1 hover:bg-gray-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </DialogHeader>
        
        <div className="space-y-6">
          {/* PDF/PPT/DOC Visualization Section */}
          {(isPDFFile || isPPTFile || isDOCFile) && hasVisualizationData && showPDFVisualization && (
            <div className="border-t pt-6">
              <PDFVisualization
                chunk={chunk}
                visualizationData={visualizationData}
                onClose={() => setShowPDFVisualization(false)}
              />
            </div>
          )}

          {/* Metadata Section */}
          <div className="bg-gray-50 rounded-lg p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Metadata</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-gray-400" />
                <span className="text-gray-600">File:</span>
                <span className="font-medium">{chunk.source_file}</span>
              </div>
              {chunk.page_number && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Page:</span>
                  <span className="font-medium">{chunk.page_number}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {chunk.content_type}
                </Badge>
                {chunk.distance && (
                  <Badge variant="outline" className="text-xs">
                    Similarity: {Math.round((1 - chunk.distance) * 100)}%
                  </Badge>
                )}
              </div>
              {(isPDFFile || isPPTFile || isDOCFile) && hasVisualizationData && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs bg-green-100 text-green-800">
                    Visualization Available
                  </Badge>
                </div>
              )}
            </div>
          </div>

          {/* Content Section */}
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Text</h3>
            <div className="bg-white border rounded-lg p-4 max-h-96 overflow-y-auto">
              <div className="text-sm text-gray-800 leading-relaxed">
                {formatContent(chunk.content)}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
} 