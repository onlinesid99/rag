"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FileText, Eye, EyeOff } from "lucide-react"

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
  } | null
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

interface PDFVisualizationProps {
  chunk: DocumentChunk
  visualizationData: VisualizationData | null
  onClose: () => void
}

export function PDFVisualization({ chunk, visualizationData, onClose }: PDFVisualizationProps) {
  const [showHighlight, setShowHighlight] = useState(true)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [imageError, setImageError] = useState(false)
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  // Get page image URL
  const getPageImageUrl = () => {
    if (!visualizationData || !chunk.source_file || !chunk.page_number) {
      console.log("❌ Missing data for PDF visualization:", {
        hasVisualizationData: !!visualizationData,
        sourceFile: chunk.source_file,
        pageNumber: chunk.page_number
      })
      return null
    }

    const fileData = visualizationData[chunk.source_file]
    if (!fileData) {
      console.log("❌ No file data found for:", chunk.source_file)
      console.log("Available files:", Object.keys(visualizationData))
      return null
    }

    const pageKey = `page_${chunk.page_number}`
    const pageData = fileData.page_images[pageKey]
    
    console.log("🔍 PDF visualization debug:", {
      pageKey,
      pageData,
      pageDataType: typeof pageData,
      fileDataKeys: Object.keys(fileData.page_images),
      chunkSourceFile: chunk.source_file,
      chunkPageNumber: chunk.page_number
    })
    
    if (pageData) {
      // Handle both string URLs (old format) and object format (new format)
      let imageUrl = null
      
      if (typeof pageData === 'string') {
        // Old format: pageData is a direct URL string
        imageUrl = pageData
        console.log("📝 Using old format URL:", imageUrl)
      } else if (typeof pageData === 'object' && pageData !== null) {
        // New format: pageData is an object with presigned_url
        imageUrl = pageData.presigned_url || pageData.s3_url || null
        console.log("📝 Using new format URL:", imageUrl)
      }
      
      console.log("✅ Image URL found:", imageUrl)
      return imageUrl
    }
    
    console.log("❌ No page data found for:", pageKey)
    console.log("Available pages:", Object.keys(fileData.page_images))
    return null
  }

  // Calculate CSS properties from bbox coordinates
  const getHighlightCSS = () => {
    console.log("🔍 getHighlightCSS called with chunk:", chunk)
    console.log("🔍 visualizationData:", visualizationData)
    
    if (!visualizationData || !chunk.source_file || !chunk.chunk_id) {
      console.log("❌ Missing required data for highlighting:", {
        hasVisualizationData: !!visualizationData,
        sourceFile: chunk.source_file,
        chunkId: chunk.chunk_id
      })
      return null
    }
    
    // Get the file data from visualization data
    const fileData = visualizationData[chunk.source_file]
    if (!fileData || !fileData.chunk_highlights) {
      console.log("❌ No file data or chunk highlights found for:", chunk.source_file)
      console.log("Available files:", Object.keys(visualizationData))
      return null
    }
    
    // Get the specific chunk highlight data
    const chunkHighlight = fileData.chunk_highlights[chunk.chunk_id]
    if (!chunkHighlight || !chunkHighlight.bbox) {
      console.log("❌ No chunk highlight or bbox found for chunk:", chunk.chunk_id)
      console.log("Available chunks:", Object.keys(fileData.chunk_highlights))
      return null
    }
    
    const bbox = chunkHighlight.bbox
    console.log("✅ Found bbox in visualizationData:", bbox)
    
    // Use the pre-calculated CSS properties from the backend if available
    if (chunkHighlight.css_properties) {
      console.log("✅ Using pre-calculated CSS properties from backend:", chunkHighlight.css_properties)
      return {
        left: chunkHighlight.css_properties.left,
        top: chunkHighlight.css_properties.top,
        width: chunkHighlight.css_properties.width,
        height: chunkHighlight.css_properties.height,
        borderColor: chunkHighlight.css_properties.borderColor || 'rgb(50, 213, 131)',
        backgroundColor: chunkHighlight.css_properties.backgroundColor || 'transparent',
        position: 'absolute' as const,
        border: chunkHighlight.css_properties.border || '2px solid rgb(50, 213, 131)',
        pointerEvents: 'none' as const,
        zIndex: parseInt(chunkHighlight.css_properties.zIndex) || 10
      }
    }
    
    // Fallback: calculate CSS from bbox coordinates
    const left = bbox.l * 100
    const top = bbox.t * 100
    const width = (bbox.r - bbox.l) * 100
    const height = (bbox.b - bbox.t) * 100
    
    console.log("🔍 Calculated CSS from bbox:", { left, top, width, height })
    
    const css = {
      left: `${left}%`,
      top: `${top}%`,
      width: `${width}%`,
      height: `${height}%`,
      borderColor: 'rgb(50, 213, 131)',
      backgroundColor: 'transparent',
      position: 'absolute' as const,
      border: '2px solid rgb(50, 213, 131)',
      pointerEvents: 'none' as const,
      zIndex: 10
    }
    
    console.log("🔍 Final CSS object:", css)
    return css
  }

  const pageImageUrl = getPageImageUrl()
  const highlightCSS = getHighlightCSS()

  const handleImageLoad = () => {
    setImageLoaded(true)
    setImageError(false)
  }

  const handleImageError = () => {
    console.log("❌ Image failed to load, URL might be expired")
    setImageError(true)
    setImageLoaded(false)
  }

  const handleRetryImage = async () => {
    console.log("🔄 Retrying image load...")
    setImageError(false)
    setImageLoaded(false)
    
    // Try to get a fresh URL from the backend
    try {
      const response = await fetch(`/api/pdf-page-image/${chunk.source_file}/${chunk.page_number}`)
      if (response.ok) {
        const data = await response.json()
        if (data.image_url) {
          setImageUrl(data.image_url)
          console.log("✅ Got fresh image URL:", data.image_url)
        }
      }
    } catch (error) {
      console.error("❌ Failed to get fresh image URL:", error)
    }
  }

  // Set the image URL when component mounts
  useEffect(() => {
    if (pageImageUrl) {
      setImageUrl(pageImageUrl)
    }
  }, [pageImageUrl])

  if (!pageImageUrl) {
    return (
      <Card className="w-full max-w-4xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-red-500" />
            Document Visualization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">
              No page image available for this chunk.
            </p>
            <p className="text-sm text-gray-400">
              File: {chunk.source_file}
              {chunk.page_number && ` | Page: ${chunk.page_number}`}
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-red-500" />
            Document Visualization
          </CardTitle>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHighlight(!showHighlight)}
              className="flex items-center gap-2 px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
            >
              {showHighlight ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              {showHighlight ? "Hide" : "Show"} Highlight
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
            >
              Close
            </button>
          </div>
        </div>
        <div className="flex items-center gap-4 text-sm text-gray-600">
          <span>File: {chunk.source_file}</span>
          {chunk.page_number && <span>Page: {chunk.page_number}</span>}
          <Badge variant="outline">{chunk.content_type}</Badge>
          {chunk.visualization_data?.confidence && (
            <Badge variant="outline">
              Confidence: {Math.round(chunk.visualization_data.confidence * 100)}%
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* PDF Page Image with Highlighting */}
          <div className="relative inline-block">
            <div className="relative">
              {imageError ? (
                <div className="w-full h-64 bg-gray-100 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <FileText className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                    <p className="text-gray-500 mb-4">Failed to load page image</p>
                    <button
                      onClick={handleRetryImage}
                      className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : (
                <img
                  src={imageUrl || pageImageUrl}
                  alt={`Page ${chunk.page_number} from ${chunk.source_file}`}
                  className="max-w-full h-auto rounded-lg border"
                  onLoad={handleImageLoad}
                  onError={handleImageError}
                  style={{ display: imageLoaded ? 'block' : 'none' }}
                />
              )}
              
              {/* Loading state */}
              {!imageLoaded && !imageError && (
                <div className="w-full h-64 bg-gray-100 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-2"></div>
                    <p className="text-gray-500">Loading page...</p>
                  </div>
                </div>
              )}

              {/* Bounding Box Highlight */}
              {(() => {
                console.log("🔍 Highlight rendering conditions:", {
                  showHighlight,
                  hasHighlightCSS: !!highlightCSS,
                  imageLoaded,
                  highlightCSS
                })
                return showHighlight && highlightCSS && imageLoaded
              })() && highlightCSS && (
                <div
                  className="absolute border-2 border-green-400 bg-transparent pointer-events-none z-10"
                  style={highlightCSS}
                >
                  {/* Optional: Add a label */}
                  <div 
                    className="absolute bottom-full rounded-[2px] border-2 px-0.5 text-highlight block group-hover:block"
                    style={{
                      backgroundColor: highlightCSS.borderColor,
                      borderColor: highlightCSS.borderColor,
                      fontSize: '10px',
                      lineHeight: '1.2',
                      left: '-2px'
                    }}
                  >
                    {chunk.chunk_id.slice(0, 8)}.text
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chunk Content */}
          <div className="mt-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Extracted Content:</h4>
            <div className="bg-gray-50 rounded-lg p-4 max-h-48 overflow-y-auto">
              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
                {chunk.content}
              </p>
            </div>
          </div>

          {/* Visualization Metadata */}
          {chunk.visualization_data && (
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Visualization Data:</h4>
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-medium">Bounding Box:</span>
                    <div className="text-gray-600 mt-1">
                      <div>Left: {Math.round((chunk.visualization_data.bbox?.l || 0) * 100)}%</div>
                      <div>Top: {Math.round((chunk.visualization_data.bbox?.t || 0) * 100)}%</div>
                      <div>Right: {Math.round((chunk.visualization_data.bbox?.r || 0) * 100)}%</div>
                      <div>Bottom: {Math.round((chunk.visualization_data.bbox?.b || 0) * 100)}%</div>
                    </div>
                  </div>
                  <div>
                    <span className="font-medium">Element Info:</span>
                    <div className="text-gray-600 mt-1">
                      <div>Class: {chunk.visualization_data.element_class || 'N/A'}</div>
                      <div>ID: {chunk.visualization_data.element_id || 'N/A'}</div>
                      <div>Area: {chunk.visualization_data.area?.toLocaleString() || 'N/A'}</div>
                      {chunk.visualization_data.confidence && (
                        <div>Confidence: {Math.round(chunk.visualization_data.confidence * 100)}%</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
} 