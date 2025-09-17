"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { 
  CheckCircle, 
  XCircle, 
  Settings, 
  Calendar,
  User,
  Database
} from "lucide-react"

interface Collection {
  id: number
  name: string
  description?: string
  organization_id: number
  created_by?: number
  weaviate_created: boolean
  user_id?: number
  access_level?: 'read' | 'write' | 'admin'
  created_at: string
  updated_at: string
}

interface CollectionCardProps {
  collection: Collection
}

export function CollectionCard({ collection }: CollectionCardProps) {
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const getAccessLevelColor = (level?: string) => {
    switch (level) {
      case 'admin':
        return 'bg-red-100 text-red-800 border-red-200'
      case 'write':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'read':
        return 'bg-green-100 text-green-800 border-green-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  return (
    <Card className="transition-all duration-200 hover:shadow-lg">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <CardTitle className="text-lg font-semibold text-gray-900 truncate">
            {collection.name}
          </CardTitle>
          <div className="flex items-center gap-1 ml-2">
            {collection.weaviate_created ? (
              <CheckCircle className="h-4 w-4 text-green-500" />
            ) : (
              <XCircle className="h-4 w-4 text-red-500" />
            )}
          </div>
        </div>
        
        {collection.description && (
          <p className="text-sm text-gray-600 line-clamp-2">
            {collection.description}
          </p>
        )}
      </CardHeader>

      <CardContent className="pt-0">
        <div className="space-y-3">

          {/* Metadata */}
          <div className="space-y-2 text-xs text-gray-500">
            <div className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              <span>Created: {formatDate(collection.created_at)}</span>
            </div>
            
            {collection.created_by && (
              <div className="flex items-center gap-1">
                <User className="h-3 w-3" />
                <span>Created by user #{collection.created_by}</span>
              </div>
            )}
            
            <div className="flex items-center gap-1">
              <Database className="h-3 w-3" />
              <span>Org ID: {collection.organization_id}</span>
            </div>
          </div>

          {/* Collection Info */}
          <div className="text-center text-sm text-gray-500">
            Collection created successfully
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
