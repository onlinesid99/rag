"use client"

import type React from "react"
import { useState, useEffect, useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { 
  Upload, 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Loader2, 
  Database, 
  Plus,
  ArrowLeft,
  RefreshCw,
  Play,
  Pause
} from "lucide-react"
import Link from "next/link"

interface Collection {
  name: string
  description?: string
  object_count: number
}

interface Role {
  id: number
  name: string
  description?: string
  is_system_role: boolean
}

interface BatchJob {
  job_id: string
  filename: string
  file_type: string
  status: string
  chunks_created?: number
  processing_time?: number
  pages_extracted?: number
  error_message?: string
}

interface BatchStatus {
  batchId: string
  totalJobs: number
  completedJobs: number
  failedJobs: number
  queuedJobs: number
  processingJobs: number
  jobs: BatchJob[]
}

interface UploadedFile {
  name: string
  size: number
  type: string
  status: 'uploaded' | 'processing' | 'processed' | 'failed'
  progress: number
  jobId?: string
  fileId?: string
  chunksCreated?: number
  pagesExtracted?: number
  processingTime?: number
  errorMessage?: string
}

export default function BulkUploadPage() {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  // Removed collection selection - using default collection with role-based tenants
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [batchId, setBatchId] = useState<string>("")
  const [batchStatus, setBatchStatus] = useState<BatchStatus | null>(null)
  const [isPolling, setIsPolling] = useState(false)
  const [error, setError] = useState<string>("")
  const [success, setSuccess] = useState<string>("")
  
  // Role selection states
  const [roles, setRoles] = useState<Role[]>([])
  const [selectedRole, setSelectedRole] = useState<string>("")
  const [isLoadingRoles, setIsLoadingRoles] = useState(false)
  const [roleHierarchy, setRoleHierarchy] = useState<any[]>([])
  const [isLoadingHierarchy, setIsLoadingHierarchy] = useState(false)
  
  // Folder upload states
  const [uploadMode, setUploadMode] = useState<'files' | 'folder'>('files')
  const [selectedFolder, setSelectedFolder] = useState<FileList | null>(null)
  const [folderFiles, setFolderFiles] = useState<File[]>([])
  const [currentFileIndex, setCurrentFileIndex] = useState(0)
  const [folderProgress, setFolderProgress] = useState(0)
  
  // Ref to track current files for polling
  const uploadedFilesRef = useRef<UploadedFile[]>([])
  
  // Ref to track file upload timestamps for timeout handling
  const fileUploadTimesRef = useRef<Map<string, number>>(new Map())
  
  // Helper function to record upload time
  const recordUploadTime = useCallback((jobId: string) => {
    if (jobId) {
      fileUploadTimesRef.current.set(jobId, Date.now())
    }
  }, [])

  // Stable navigation handlers to prevent issues during Fast Refresh
  const handleBackToChatClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    // Use setTimeout to ensure the event is fully processed
    setTimeout(() => {
      window.location.href = '/'
    }, 0)
  }, [])

  // Load roles and hierarchy on component mount
  useEffect(() => {
    loadRoles()
    loadRoleHierarchy()
  }, [])

  // Update ref whenever uploadedFiles changes
  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles
  }, [uploadedFiles])

  // Poll batch status if batchId exists
  useEffect(() => {
    if (batchId && !isPolling) {
      setIsPolling(true)
      pollBatchStatus()
    }
  }, [batchId])

  const pollFileStatus = useCallback(async (jobId: string, fileName: string) => {
    try {
      const response = await fetch(`/api/ingestion-status?job_id=${jobId}`)
      
      if (response.ok) {
        const statusData = await response.json()
        
        // Update file status directly from database
        setUploadedFiles(prev => prev.map(file => {
          if (file.jobId === jobId) {
            const newStatus = statusData.status as 'uploaded' | 'processing' | 'processed' | 'failed'
            return {
              ...file,
              status: newStatus,
              chunksCreated: statusData.chunks_created,
              pagesExtracted: statusData.pages_extracted,
              processingTime: statusData.processing_time,
              errorMessage: statusData.error_message,
              progress: newStatus === 'processed' ? 100 : newStatus === 'failed' ? 0 : 50
            }
          }
          return file
        }))
      } else {
        const errorText = await response.text()
        
        // If API returns 404 or 500, mark as failed
        if (response.status === 404 || response.status >= 500) {
          setUploadedFiles(prev => prev.map(file => {
            if (file.jobId === jobId) {
              return {
                ...file,
                status: 'failed' as const,
                errorMessage: `API Error: ${response.status} - ${errorText}`,
                progress: 0
              }
            }
            return file
          }))
        }
      }
    } catch (error) {
      // Mark as failed on network errors
      setUploadedFiles(prev => prev.map(file => {
        if (file.jobId === jobId) {
          return {
            ...file,
            status: 'failed' as const,
            errorMessage: `Network Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
            progress: 0
          }
        }
        return file
      }))
    }
  }, [])

  // Poll individual file status until all files reach final state
  useEffect(() => {
    // Get files that need polling (not in final state)
    const filesToPoll = uploadedFiles.filter(f => f.jobId && f.status !== 'processed' && f.status !== 'failed')
    
    if (filesToPoll.length > 0) {
      const interval = setInterval(() => {
        // Get current files that need polling from ref
        const currentFilesToPoll = uploadedFilesRef.current.filter(f => f.jobId && f.status !== 'processed' && f.status !== 'failed')
        
        const now = Date.now()
        const TIMEOUT_MS = 5 * 60 * 1000 // 5 minutes timeout
        
        currentFilesToPoll.forEach(file => {
          if (file.jobId) {
            // Check if file has been stuck in uploaded status for too long
            if (file.status === 'uploaded') {
              const uploadTime = fileUploadTimesRef.current.get(file.jobId)
              if (uploadTime && (now - uploadTime) > TIMEOUT_MS) {
                setUploadedFiles(prev => prev.map(f => 
                  f.jobId === file.jobId 
                    ? { ...f, status: 'failed' as const, errorMessage: 'Processing timeout - file stuck in uploaded status', progress: 0 }
                    : f
                ))
                return
              }
            }
            
            pollFileStatus(file.jobId, file.name)
          }
        })
      }, 2000) // Poll every 2 seconds

      return () => clearInterval(interval)
    }
  }, [uploadedFiles, pollFileStatus]) // Depend on the entire array to catch all changes

  // Removed loadCollections - using default collection

  const loadRoles = async () => {
    try {
      setIsLoadingRoles(true)
      const response = await fetch('/api/roles')
      const data = await response.json()
      
      if (data.error) {
        console.error('Failed to load roles:', data.error)
        return
      }
      
      setRoles(data.roles || [])
      // Set default role to 'member' if available
      const memberRole = data.roles?.find((role: Role) => role.name.toLowerCase() === 'member')
      if (memberRole && !selectedRole) {
        setSelectedRole(memberRole.id.toString())
      }
    } catch (error) {
      console.error('Error loading roles:', error)
    } finally {
      setIsLoadingRoles(false)
    }
  }

  const loadRoleHierarchy = async () => {
    try {
      setIsLoadingHierarchy(true)
      const response = await fetch('/api/role-hierarchies')
      const data = await response.json()
      
      if (data.error) {
        console.error('Failed to load role hierarchy:', data.error)
        return
      }
      
      setRoleHierarchy(data.hierarchies || [])
    } catch (error) {
      console.error('Error loading role hierarchy:', error)
    } finally {
      setIsLoadingHierarchy(false)
    }
  }

  // Get accessible roles for the selected role
  const getAccessibleRoles = (selectedRoleId: string) => {
    if (!selectedRoleId || !roleHierarchy || !roleHierarchy.length) return []
    
    const selectedRoleHierarchy = roleHierarchy.find(h => h.role_id.toString() === selectedRoleId)
    if (!selectedRoleHierarchy) return []
    
    // Level 0 roles can see all roles (including other level 0 roles)
    // Other roles can see their level and higher levels (lower hierarchy_level number)
    const accessibleRoles = roleHierarchy.filter(h => {
      if (selectedRoleHierarchy.hierarchy_level === 0) {
        // Level 0 can see all roles
        return true
      } else {
        // Other levels can see their level and higher levels
        return h.hierarchy_level <= selectedRoleHierarchy.hierarchy_level
      }
    })
    
    return accessibleRoles.sort((a, b) => a.hierarchy_level - b.hierarchy_level)
  }

  // Get role name by ID
  const getRoleName = (roleId: number) => {
    const role = roles.find(r => r.id === roleId)
    return role ? role.name : `Role ${roleId}`
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    setSelectedFiles(files)
    
    // Create uploaded files list
    const filesList: UploadedFile[] = files.map(file => ({
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'uploaded',
      progress: 0
    }))
    setUploadedFiles(filesList)
  }

  const handleFolderSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    
    // Filter for supported file types
    const supportedExtensions = ['.pdf', '.xlsx', '.xls', '.docx', '.doc', '.pptx', '.ppt']
    const supportedFiles = files.filter(file => {
      const extension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'))
      return supportedExtensions.includes(extension)
    })
    
    setFolderFiles(supportedFiles)
    setSelectedFolder(event.target.files)
    setCurrentFileIndex(0)
    setFolderProgress(0)
    
    // Create uploaded files list for folder files
    const filesList: UploadedFile[] = supportedFiles.map(file => ({
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'uploaded',
      progress: 0
    }))
    setUploadedFiles(filesList)
  }

  const handleUpload = async () => {
    const filesToUpload = uploadMode === 'folder' ? folderFiles : selectedFiles
    
    if (!filesToUpload || filesToUpload.length === 0) {
      setError("Please select files to upload")
      return
    }

    if (!selectedRole) {
      setError("Please select a role for file access")
      return
    }

    // Removed collection validation - using default collection

    setIsUploading(true)
    setUploadProgress(0)
    setError("")
    setSuccess("")

    try {
      if (uploadMode === 'folder') {
        // Process folder files one by one with progress updates
        await processFolderUpload(filesToUpload)
      } else {
        // Process individual files as before
        await processIndividualUpload(filesToUpload)
      }
      
    } catch (error) {
      console.error('Upload error:', error)
      setError(error instanceof Error ? error.message : 'Upload failed')
      setUploadedFiles(prev => prev.map(file => ({ ...file, status: 'failed', progress: 0 })))
    } finally {
      setIsUploading(false)
    }
  }

  const processIndividualUpload = async (files: File[]) => {
    // Process each file individually
    let processingCount = 0
    let completedCount = 0
    let errorCount = 0
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const formData = new FormData()
      formData.append('file', file)
    
    // Add role information - will use default collection with role-based tenant
    if (selectedRole) {
      formData.append('role_id', selectedRole)
    }

      // Update file status to uploading
      setUploadedFiles(prev => prev.map((f, index) => 
        index === i 
          ? { ...f, status: 'uploaded', progress: 0 }
          : f
      ))

      let timeoutId: NodeJS.Timeout | undefined

      try {
        // Smart timeout handling
        const controller = new AbortController()
        timeoutId = setTimeout(() => controller.abort(), 2400000) // 40 minutes timeout

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
          signal: controller.signal
        })

        if (timeoutId) clearTimeout(timeoutId) // Clear timeout on successful response

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Upload failed: ${response.status} - ${errorText}`)
        }

        const result = await response.json()

        if (result.error) {
          throw new Error(result.error)
        }

        // Fetch actual job status immediately after upload
        if (result.jobId) {
          try {
            const statusResponse = await fetch(`/api/ingestion-status?job_id=${result.jobId}`)
            if (statusResponse.ok) {
              const statusData = await statusResponse.json()
              
              const actualStatus = statusData.status as 'uploaded' | 'processing' | 'processed' | 'failed'
              setUploadedFiles(prev => prev.map((f, index) => 
                index === i 
                  ? { 
                      ...f, 
                      status: actualStatus, 
                      progress: actualStatus === 'processed' ? 100 : actualStatus === 'failed' ? 0 : 50,
                      jobId: result.jobId,
                      fileId: result.jobId,
                      chunksCreated: statusData.chunks_created,
                      pagesExtracted: statusData.pages_extracted,
                      processingTime: statusData.processing_time,
                      errorMessage: statusData.error_message
                    }
                  : f
              ))
              
              // Record upload time for timeout tracking
              recordUploadTime(result.jobId)
            } else {
              // Fallback if status fetch fails
              setUploadedFiles(prev => prev.map((f, index) => 
                index === i 
                  ? { 
                      ...f, 
                      status: 'processing', 
                      progress: 50,
                      jobId: result.jobId,
                      fileId: result.jobId
                    }
                  : f
              ))
            }
          } catch (error) {
            // Fallback if status fetch fails
            setUploadedFiles(prev => prev.map((f, index) => 
              index === i 
                ? { 
                    ...f, 
                    status: 'processing', 
                    progress: 50,
                    jobId: result.jobId,
                    fileId: result.jobId
                  }
                : f
            ))
          }
        } else {
          // No jobId, set to completed
          setUploadedFiles(prev => prev.map((f, index) => 
            index === i 
              ? { 
                  ...f, 
                  status: 'processed', 
                  progress: 100,
                  jobId: result.jobId,
                  fileId: result.jobId
                }
              : f
          ))
        }
        
        // Small delay to show progress
        await new Promise(resolve => setTimeout(resolve, 500))
        
      } catch (error: any) {
        if (timeoutId) clearTimeout(timeoutId) // Clear timeout on error too
        
        console.error(`Error uploading ${file.name}:`, error)
        
        // Smart error handling
        if (error.name === 'AbortError') {
          // Timeout occurred - but processing might still be happening
          setUploadedFiles(prev => prev.map((f, index) => 
            index === i 
              ? { ...f, status: 'processing', progress: 50 }
              : f
          ))
        } else if (error.message?.includes('fetch failed') || error.message?.includes('ECONNREFUSED')) {
          // Server connection issue - but processing might continue
          setUploadedFiles(prev => prev.map((f, index) => 
            index === i 
              ? { ...f, status: 'processing', progress: 50 }
              : f
          ))
        } else {
          // Actual error
          setUploadedFiles(prev => prev.map((f, index) => 
            index === i 
              ? { ...f, status: 'failed', progress: 0 }
              : f
          ))
        }
      }
    }
    
    // Show appropriate success message
    setSuccess(`Successfully uploaded ${files.length} files. Files are being processed in the background.`)
  }

  const processFolderUpload = async (files: File[]) => {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      setCurrentFileIndex(i)
      
      // Update progress for current file
      const fileProgress = ((i + 1) / files.length) * 100
      setFolderProgress(fileProgress)
      
      // Update file status
      setUploadedFiles(prev => prev.map((f, index) => 
        index === i 
          ? { ...f, status: 'uploaded', progress: 0 }
          : f
      ))
      
      try {
        const formData = new FormData()
        formData.append('file', file)
        
        // Add role information - will use default collection with role-based tenant
        if (selectedRole) {
          formData.append('role_id', selectedRole)
        }

        // Add timeout and retry logic
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 2400000) // 40 minutes timeout

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
          signal: controller.signal
        })

        clearTimeout(timeoutId)

        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Upload failed: ${response.status} - ${errorText}`)
        }

        const result = await response.json()

        if (result.error) {
          throw new Error(result.error)
        }

        // Fetch actual job status immediately after upload
        if (result.jobId) {
          try {
            const statusResponse = await fetch(`/api/ingestion-status?job_id=${result.jobId}`)
            if (statusResponse.ok) {
              const statusData = await statusResponse.json()
              
              const actualStatus = statusData.status as 'uploaded' | 'processing' | 'processed' | 'failed'
              setUploadedFiles(prev => prev.map((f, index) => 
                index === i 
                  ? { 
                      ...f, 
                      status: actualStatus, 
                      progress: actualStatus === 'processed' ? 100 : actualStatus === 'failed' ? 0 : 50,
                      jobId: result.jobId,
                      fileId: result.jobId,
                      chunksCreated: statusData.chunks_created,
                      pagesExtracted: statusData.pages_extracted,
                      processingTime: statusData.processing_time,
                      errorMessage: statusData.error_message
                    }
                  : f
              ))
              
              // Record upload time for timeout tracking
              recordUploadTime(result.jobId)
            } else {
              // Fallback if status fetch fails
              setUploadedFiles(prev => prev.map((f, index) => 
                index === i 
                  ? { 
                      ...f, 
                      status: 'processing', 
                      progress: 50,
                      jobId: result.jobId,
                      fileId: result.jobId
                    }
                  : f
              ))
            }
          } catch (error) {
            // Fallback if status fetch fails
            setUploadedFiles(prev => prev.map((f, index) => 
              index === i 
                ? { 
                    ...f, 
                    status: 'processing', 
                    progress: 50,
                    jobId: result.jobId,
                    fileId: result.jobId
                  }
                : f
            ))
          }
        } else {
          // No jobId, set to completed
          setUploadedFiles(prev => prev.map((f, index) => 
            index === i 
              ? { 
                  ...f, 
                  status: 'processed', 
                  progress: 100,
                  jobId: result.jobId,
                  fileId: result.jobId
                }
              : f
          ))
        }
        
        // Update overall progress
        setUploadProgress(fileProgress)
        
        // Small delay to show progress
        await new Promise(resolve => setTimeout(resolve, 500))
        
      } catch (error) {
        console.error(`Error uploading ${file.name}:`, error)
        
        // Check if it's a timeout/abort error
        if (error instanceof Error) {
          if (error.name === 'AbortError') {
            // Server is processing, set to processing status
            setUploadedFiles(prev => prev.map((f, index) => 
              index === i 
                ? { ...f, status: 'processing', progress: 50 }
                : f
            ))
            continue
          } else if (error.message.includes('fetch failed') || error.message.includes('ECONNREFUSED')) {
            // Server connection issue, but processing might continue
            setUploadedFiles(prev => prev.map((f, index) => 
              index === i 
                ? { ...f, status: 'processing', progress: 50 }
                : f
            ))
            continue
          }
        }
        
        // Only show error for actual failures
        setUploadedFiles(prev => prev.map((f, index) => 
          index === i 
            ? { ...f, status: 'failed', progress: 0 }
            : f
        ))
      }
    }
    
    setSuccess(`Successfully processed ${files.length} files from folder.`)
  }

  const pollBatchStatus = useCallback(async () => {
    if (!batchId) return

    try {
      const response = await fetch(`/api/batch-status/${batchId}`)
      const data = await response.json()

      if (data.error) {
        console.error('Batch status error:', data.error)
        return
      }

      setBatchStatus(data)

      // Continue polling if there are still queued or processing jobs
      if (data.queuedJobs > 0 || data.processingJobs > 0) {
        setTimeout(pollBatchStatus, 5000) // Poll every 5 seconds
      } else {
        setIsPolling(false)
      }
    } catch (error) {
      console.error('Error polling batch status:', error)
      setIsPolling(false)
    }
  }, [batchId])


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
        return <FileText className="h-4 w-4 text-gray-500" />
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'processed':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'processing':
        return <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
      case 'uploaded':
        return <Loader2 className="h-4 w-4 animate-spin text-yellow-500" />
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-500" />
      default:
        return null
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm shadow-sm relative z-20">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 text-gray-600 hover:text-gray-800 relative z-10 pointer-events-auto">
              <ArrowLeft className="h-4 w-4" />
              <span 
                onClick={handleBackToChatClick}
                className="cursor-pointer"
                style={{ pointerEvents: 'auto', position: 'relative', zIndex: 10 }}
              >
                Back to Chat
              </span>
            </Link>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Bulk Document Upload
              </h1>
              <p className="text-sm text-gray-600">Upload multiple documents for background processing</p>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Upload Section */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5" />
                  Select Files or Folder
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Upload Mode Toggle */}
                <div className="flex gap-2 mb-4">
                  <Button
                    variant={uploadMode === 'files' ? 'default' : 'outline'}
                    onClick={() => setUploadMode('files')}
                    disabled={isUploading}
                    className="flex-1"
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Individual Files
                  </Button>
                  <Button
                    variant={uploadMode === 'folder' ? 'default' : 'outline'}
                    onClick={() => setUploadMode('folder')}
                    disabled={isUploading}
                    className="flex-1"
                  >
                    <Database className="h-4 w-4 mr-2" />
                    Folder Upload
                  </Button>
                </div>

                {uploadMode === 'files' ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors">
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xlsx,.xls,.pptx,.ppt"
                      onChange={handleFileSelect}
                      className="hidden"
                      id="file-upload"
                      disabled={isUploading}
                    />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Upload className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                      <p className="text-lg font-medium text-gray-700 mb-2">
                        {selectedFiles.length > 0 ? `${selectedFiles.length} files selected` : 'Click to select files'}
                      </p>
                      <p className="text-sm text-gray-500">
                        Supports PDF, Excel, Word, and PowerPoint files
                      </p>
                    </label>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors">
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xlsx,.xls,.pptx,.ppt"
                      onChange={handleFolderSelect}
                      className="hidden"
                      id="folder-upload"
                      disabled={isUploading}
                      {...{ webkitdirectory: "", directory: "" }}
                    />
                    <label htmlFor="folder-upload" className="cursor-pointer">
                      <Database className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                      <p className="text-lg font-medium text-gray-700 mb-2">
                        {folderFiles.length > 0 ? `${folderFiles.length} files found in folder` : 'Click to select folder'}
                      </p>
                      <p className="text-sm text-gray-500">
                        Select a folder to upload all supported files recursively
                      </p>
                    </label>
                  </div>
                )}

                {(uploadMode === 'files' ? selectedFiles.length > 0 : folderFiles.length > 0) && (
                  <div className="space-y-2">
                    <h4 className="font-medium text-gray-700">
                      {uploadMode === 'files' ? 'Selected Files:' : 'Files Found in Folder:'}
                    </h4>
                    <ScrollArea className="h-32">
                      <div className="space-y-2">
                        {(uploadMode === 'files' ? selectedFiles : folderFiles).map((file, index) => (
                          <div key={index} className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                            {getFileIcon(file.name)}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-700 truncate">{file.name}</p>
                              <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Removed Vector Database Settings - using default collection with role-based tenants */}

            {/* Role Selection Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Role Assignment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Select Role for File Access</label>
                  <Select 
                    value={selectedRole} 
                    onValueChange={setSelectedRole} 
                    disabled={isUploading || isLoadingRoles}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={isLoadingRoles ? "Loading roles..." : "Select a role"} />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={role.id.toString()}>
                          <div className="flex items-center gap-2">
                            <span>{role.name}</span>
                            {role.is_system_role && (
                              <Badge variant="secondary" className="text-xs">
                                System
                              </Badge>
                            )}
                            {role.description && (
                              <span className="text-xs text-gray-500">
                                - {role.description}
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-gray-500">
                    Files will be accessible to users with this role and higher roles in the hierarchy.
                  </p>
                </div>

                <Button
                  onClick={loadRoles}
                  variant="outline"
                  size="sm"
                  disabled={isUploading || isLoadingRoles}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh Roles
                </Button>
              </CardContent>
            </Card>

            {/* Role Hierarchy Display */}
            {selectedRole && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Access Hierarchy
                  </CardTitle>
                  <p className="text-sm text-gray-600">
                    Files uploaded with the selected role will be accessible to these roles:
                  </p>
                </CardHeader>
                <CardContent>
                  {isLoadingHierarchy ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Loading hierarchy...
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {getAccessibleRoles(selectedRole).map((hierarchyRole, index) => (
                        <div key={hierarchyRole.role_id} className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-sm font-medium text-blue-700">
                              {hierarchyRole.hierarchy_level}
                            </div>
                            <div className="flex flex-col">
                              <span className="font-medium text-gray-900">
                                {getRoleName(hierarchyRole.role_id)}
                              </span>
                              <span className="text-xs text-gray-500">
                                Level {hierarchyRole.hierarchy_level}
                              </span>
                            </div>
                          </div>
                          
                          {index < getAccessibleRoles(selectedRole).length - 1 && (
                            <div className="flex-1 flex items-center">
                              <div className="flex-1 h-px bg-gray-200"></div>
                              <div className="mx-2 text-gray-400">
                                <ArrowLeft className="h-4 w-4 rotate-90" />
                              </div>
                              <div className="flex-1 h-px bg-gray-200"></div>
                            </div>
                          )}
                        </div>
                      ))}
                      
                      {getAccessibleRoles(selectedRole).length === 0 && (
                        <div className="text-center py-4 text-gray-500">
                          <AlertCircle className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                          <p>No hierarchy found for selected role</p>
                        </div>
                      )}
                    </div>
                  )}
                  
                  <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                      <div className="text-sm text-blue-800">
                        <p className="font-medium">Access Control:</p>
                        <p className="text-xs mt-1">
                          Higher-level roles can access files from lower-level roles. 
                          Files uploaded with "{getRoleName(parseInt(selectedRole))}" will be accessible to all roles shown above.
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Button
              onClick={handleUpload}
              disabled={isUploading || (uploadMode === 'files' ? selectedFiles.length === 0 : folderFiles.length === 0) || !selectedRole}
              className="w-full h-12 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  {uploadMode === 'folder' ? 'Processing Folder...' : 'Uploading...'}
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Start Upload ({uploadMode === 'folder' ? folderFiles.length : selectedFiles.length} files)
                </>
              )}
            </Button>

            {isUploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>
                    {uploadMode === 'folder' ? 'Folder Upload Progress' : 'Upload Progress'}
                    {uploadMode === 'folder' && folderFiles.length > 0 && (
                      <span className="text-xs text-gray-500 ml-2">
                        ({currentFileIndex + 1}/{folderFiles.length})
                      </span>
                    )}
                  </span>
                  <span>{uploadMode === 'folder' ? folderProgress : uploadProgress}%</span>
                </div>
                <Progress value={uploadMode === 'folder' ? folderProgress : uploadProgress} className="h-2" />
                {uploadMode === 'folder' && folderFiles.length > 0 && currentFileIndex < folderFiles.length && (
                  <div className="text-xs text-gray-500">
                    Processing: {folderFiles[currentFileIndex]?.name}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Status Section */}
          <div className="space-y-6">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {success && (
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>{success}</AlertDescription>
              </Alert>
            )}

            {batchStatus && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Play className="h-5 w-5" />
                    Processing Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-3 bg-blue-50 rounded-lg">
                      <div className="text-2xl font-bold text-blue-600">{batchStatus.totalJobs}</div>
                      <div className="text-sm text-blue-600">Total Jobs</div>
                    </div>
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <div className="text-2xl font-bold text-green-600">{batchStatus.completedJobs}</div>
                      <div className="text-sm text-green-600">Completed</div>
                    </div>
                    <div className="text-center p-3 bg-yellow-50 rounded-lg">
                      <div className="text-2xl font-bold text-yellow-600">{batchStatus.processingJobs}</div>
                      <div className="text-sm text-yellow-600">Processing</div>
                    </div>
                    <div className="text-center p-3 bg-red-50 rounded-lg">
                      <div className="text-2xl font-bold text-red-600">{batchStatus.failedJobs}</div>
                      <div className="text-sm text-red-600">Failed</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-medium text-gray-700">Job Details:</h4>
                    <ScrollArea className="h-64">
                      <div className="space-y-2">
                        {batchStatus.jobs.map((job) => (
                          <div key={job.job_id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                            {getStatusIcon(job.status)}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-700 truncate">{job.filename}</p>
                              <p className="text-xs text-gray-500">
                                {job.status} • {job.file_type}
                                {job.chunks_created && ` • ${job.chunks_created} chunks`}
                                {job.processing_time && ` • ${job.processing_time.toFixed(2)}s`}
                              </p>
                            </div>
                            <Badge variant={job.status === 'completed' ? 'default' : job.status === 'failed' ? 'destructive' : 'secondary'}>
                              {job.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                </CardContent>
              </Card>
            )}

            {uploadedFiles.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Upload Results</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {uploadedFiles.map((file, index) => (
                      <div key={index} className="flex items-center gap-3 p-2 bg-gray-50 rounded">
                        {getFileIcon(file.name)}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-700 truncate">{file.name}</p>
                          <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge variant={file.status === 'processed' ? 'default' : file.status === 'failed' ? 'destructive' : 'secondary'}>
                            {file.status}
                          </Badge>
                          {file.chunksCreated && (
                            <span className="text-xs text-gray-500">
                              {file.chunksCreated} chunks
                            </span>
                          )}
                          {file.pagesExtracted && (
                            <span className="text-xs text-gray-500">
                              {file.pagesExtracted} pages
                            </span>
                          )}
                          {file.processingTime && (
                            <span className="text-xs text-gray-500">
                              {file.processingTime}ms
                            </span>
                          )}
                          {file.errorMessage && (
                            <span className="text-xs text-red-500 truncate max-w-32">
                              {file.errorMessage}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  )
} 