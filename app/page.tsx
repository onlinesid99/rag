"use client"

import type React from "react"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"

import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Send, FileText, Loader2, FileIcon } from "lucide-react"
import { NumberedSources } from "@/components/numbered-sources"
import { HeaderControls } from "../components/header-controls"
import { useAdminSetup } from "../hooks/use-admin-setup"
import SetupOrganizationPage from "./setup-organization/page"
import SetupAWSPage from "./setup-aws/page"

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
}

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



// Render markdown with limited styling
const renderMarkdown = (text: string) => {
  return text
    // Headers
    .replace(/^### (.*$)/gim, '<h3 class="text-lg font-semibold text-gray-800 mt-4 mb-2">$1</h3>')
    .replace(/^## (.*$)/gim, '<h2 class="text-xl font-bold text-gray-900 mt-6 mb-3">$1</h2>')
    .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold text-gray-900 mt-6 mb-4">$1</h1>')
    // Bold/Italic
    .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
    .replace(/\*(.*?)\*/g, '<em class="italic">$1</em>')
    // Code blocks / inline
    .replace(/```([\s\S]*?)```/g, '<pre class="bg-gray-100 p-3 rounded-md overflow-x-auto my-3"><code>$1</code></pre>')
    .replace(/`(.*?)`/g, '<code class="bg-gray-100 px-1 py-0.5 rounded text-sm">$1</code>')
    // HTML tables
    .replace(/<table([\s\S]*?)<\/table>/g, (match) => match
      .replace(/<table/g, '<table class="border-collapse border border-gray-300 my-2 w-full text-xs"')
      .replace(/<th/g, '<th class="border border-gray-300 px-2 py-1 text-left bg-gray-50 font-semibold text-xs"')
      .replace(/<td/g, '<td class="border border-gray-300 px-2 py-1 text-xs"')
    )
    // Markdown tables (basic)
    .replace(/\|(.+)\|/g, (match) => {
      const cells = match.split('|').filter(cell => cell.trim())
      if (cells.length > 1) {
        const headerCells = cells.map(cell => `<th class="border border-gray-300 px-2 py-1 text-left bg-gray-50 font-semibold text-xs">${cell.trim()}</th>`).join('')
        return `<table class="border-collapse border border-gray-300 my-2 w-full text-xs"><thead><tr>${headerCells}</tr></thead><tbody>`
      }
      return match
    })
    .replace(/\n\|(.+)\|\n/g, (match) => {
      const cells = match.split('|').filter(cell => cell.trim())
      if (cells.length > 1) {
        const dataCells = cells.map(cell => `<td class="border border-gray-300 px-2 py-1 text-xs">${cell.trim()}</td>`).join('')
        return `<tr>${dataCells}</tr>`
      }
      return match
    })
    .replace(/(<\/tbody><\/table>)/g, '</tbody></table>')
    // Lists
    .replace(/^\* (.*$)/gim, '<li class="ml-4">$1</li>')
    .replace(/^- (.*$)/gim, '<li class="ml-4">$1</li>')
    // Paragraphs
    .replace(/\n\n+/g, '</p><p class="mb-3">')
    .replace(/\n/g, ' ')
}

export default function RAGChatInterface() {
  const { isAdmin, needsOrgSetup, needsAwsSetup, isLoading: adminLoading } = useAdminSetup()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [documentChunks, setDocumentChunks] = useState<DocumentChunk[]>([])
  const [visualizationData, setVisualizationData] = useState<VisualizationData | null>(null)
  const [lastQueryResult, setLastQueryResult] = useState<any>(null)
  // Collection selection removed - using tenant-based search instead

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput("")
    setIsLoading(true)

    try {
      const response = await fetch("/api/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [...messages, userMessage]
        })
      })

      if (!response.ok) {
        throw new Error("Query failed")
      }

      const result = await response.json()
      
      // Update chunks with real data
      if (result.chunks && Array.isArray(result.chunks)) {
        setDocumentChunks(result.chunks)
      }

      // Update visualization data
      if (result.visualization_data) {
        setVisualizationData(result.visualization_data)
      } else {
        setVisualizationData(null)
      }

      // Store the result for source filtering info
      setLastQueryResult(result)

      // Add the AI response to messages
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: result.content || "No response received",
        timestamp: new Date()
      }

      setMessages(prev => [...prev, assistantMessage])
    } catch (error) {
      console.error("Query error:", error)
      
      // Add error message
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Sorry, I encountered an error while processing your request. Please try again.",
        timestamp: new Date()
      }
      
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value)
  }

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

  // Show loading state while checking admin setup
  if (adminLoading) {
    return (
      <div className="flex flex-col h-[calc(100vh-80px)] bg-gradient-to-br from-slate-50 to-blue-50 items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  // Show organization setup page for admin users who need org setup
  if (needsOrgSetup) {
    return <SetupOrganizationPage />
  }

  // Show AWS setup page for admin users who need AWS setup
  if (needsAwsSetup) {
    return <SetupAWSPage />
  }

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="flex-1 flex max-w-6xl mx-auto w-full">
        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col">
          {/* Messages */}
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-6">
              {messages.length === 0 && (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-blue-100 to-purple-100 rounded-full flex items-center justify-center">
                    <FileText className="h-8 w-8 text-blue-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">Start a conversation</h3>
                  <p className="text-gray-600">Upload a document and ask questions about its content.</p>
                </div>
              )}

              {messages.map((message, index) => (
                <div key={message.id} className="space-y-4">
                  <div className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                    <Card
                      className={`max-w-[80%] ${
                        message.role === "user"
                          ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white"
                          : "bg-white shadow-sm hover:shadow-md transition-shadow"
                      }`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                              message.role === "user"
                                ? "bg-white/20 text-white"
                                : "bg-gradient-to-br from-purple-100 to-blue-100 text-purple-600"
                            }`}
                          >
                            {message.role === "user" ? "U" : "AI"}
                          </div>
                          <div className="flex-1">
                            {message.role === "assistant" ? (
                              <div 
                                className="text-sm leading-relaxed text-gray-800 prose chat-prose max-w-none"
                                dangerouslySetInnerHTML={{ 
                                  __html: renderMarkdown(message.content) 
                                }}
                              />
                            ) : (
                              <p className="text-sm leading-relaxed text-white">
                                {message.content}
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Show numbered sources after AI responses */}
                  {message.role === "assistant" && index === messages.length - 1 && documentChunks.length > 0 && (
                    <div className="ml-4">
                      <NumberedSources 
                        chunks={documentChunks} 
                        visualizationData={visualizationData}
                        sourcesUsed={lastQueryResult?.sources_used}
                        totalSourcesAvailable={lastQueryResult?.total_sources_available}
                      />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <Card className="bg-white shadow-sm">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-100 to-blue-100 flex items-center justify-center">
                          <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
                        </div>
                        <p className="text-sm text-gray-600">AI is thinking...</p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Input Area */}
          <div className="border-t bg-white/80 backdrop-blur-sm p-4">
            <form onSubmit={handleSubmit} className="flex gap-3">
              <div className="flex-1 relative">
                <Input
                  value={input}
                  onChange={handleInputChange}
                  placeholder="Ask a question about your documents..."
                  className="pr-12 h-12 text-base border-gray-200 focus:border-blue-300 focus:ring-blue-200"
                  disabled={isLoading}
                />
              </div>
              <Button
                type="submit"
                disabled={isLoading || !input.trim()}
                className="h-12 px-6 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 transition-all duration-200"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
