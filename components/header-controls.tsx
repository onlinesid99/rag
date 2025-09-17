"use client"

import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Upload, Loader2, CheckCircle, AlertCircle, Settings } from "lucide-react"
import Link from "next/link"
import { usePermissions } from "@/hooks/use-permissions"

interface UploadStatus {
  jobId: string
  status: "uploading" | "processing" | "completed" | "error"
  fileName: string
  progress?: number
  chunksCreated?: number
  pagesExtracted?: number
  processingTime?: number
}

// Collection interface removed - using tenant-based search instead

interface HeaderControlsProps {
  uploadStatus?: UploadStatus | null
}

export function HeaderControls({ 
  uploadStatus: propUploadStatus 
}: HeaderControlsProps) {
  const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(propUploadStatus || null)
  const { canManageCollections, isLoading: permissionsLoading } = usePermissions()

  // Use props if provided, otherwise use local state
  const currentUploadStatus = propUploadStatus !== undefined ? propUploadStatus : uploadStatus


  // Collection loading removed - using tenant-based search instead

  // Stable navigation handler
  const handleBulkUploadClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setTimeout(() => {
      window.location.href = '/bulk-upload'
    }, 0)
  }, [])

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "uploading":
      case "processing":
        return <Loader2 className="h-4 w-4 animate-spin" />
      case "completed":
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case "error":
        return <AlertCircle className="h-4 w-4 text-red-500" />
      default:
        return null
    }
  }

  return (
    <div className="flex items-center gap-4">
      {/* Collection Management Button - Only show if user has permission */}
      {canManageCollections && (
        <Link href="/collections/manage" className="relative z-10">
          <Button
            variant="outline"
            size="sm"
            className="hover:bg-blue-50 transition-colors"
          >
            <Settings className="h-4 w-4 mr-2" />
            Manage Collections
          </Button>
        </Link>
      )}


      {/* Upload Status */}
      {currentUploadStatus && (
        <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg">
          {getStatusIcon(currentUploadStatus.status)}
          <span className="text-sm font-medium">{currentUploadStatus.fileName}</span>
          <Badge variant={currentUploadStatus.status === "completed" ? "default" : "secondary"}>
            {currentUploadStatus.status}
          </Badge>
          {currentUploadStatus.chunksCreated && (
            <Badge variant="outline" className="text-xs">
              {currentUploadStatus.chunksCreated} chunks
            </Badge>
          )}
          {currentUploadStatus.pagesExtracted && (
            <Badge variant="outline" className="text-xs">
              {currentUploadStatus.pagesExtracted} pages
            </Badge>
          )}
        </div>
      )}

      {/* Bulk Upload Button */}
      <Link href="/bulk-upload" className="relative z-10">
        <Button
          variant="outline"
          className="hover:bg-green-50 transition-colors bg-transparent relative z-10 pointer-events-auto"
          onClick={handleBulkUploadClick}
          style={{ pointerEvents: 'auto', position: 'relative', zIndex: 10 }}
        >
          <Upload className="h-4 w-4 mr-2" />
          Bulk Upload
        </Button>
      </Link>
    </div>
  )
}
