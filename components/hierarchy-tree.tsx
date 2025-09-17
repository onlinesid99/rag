"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Users, ChevronRight, Circle } from "lucide-react"

interface RoleHierarchy {
  id: number
  organization_id: number
  role_id: number
  parent_role_id?: number
  hierarchy_level: number
  display_order: number
  role_name?: string
  parent_role_name?: string
}

interface HierarchyTreeProps {
  hierarchies: RoleHierarchy[]
  roles: Array<{ id: number; name: string }>
}

export function HierarchyTree({ hierarchies, roles }: HierarchyTreeProps) {
  // Build a tree structure from the flat hierarchy list
  const buildTree = (hierarchies: RoleHierarchy[]) => {
    const roleMap = new Map<number, RoleHierarchy>()
    const childrenMap = new Map<number, RoleHierarchy[]>()
    
    // Create maps for easy lookup
    hierarchies.forEach(hierarchy => {
      roleMap.set(hierarchy.role_id, hierarchy)
      
      if (hierarchy.parent_role_id) {
        if (!childrenMap.has(hierarchy.parent_role_id)) {
          childrenMap.set(hierarchy.parent_role_id, [])
        }
        childrenMap.get(hierarchy.parent_role_id)!.push(hierarchy)
      }
    })
    
    // Find root nodes (no parent)
    const rootNodes = hierarchies.filter(h => !h.parent_role_id)
      .sort((a, b) => a.display_order - b.display_order)
    
    return rootNodes
  }

  const renderNode = (hierarchy: RoleHierarchy, level: number = 0) => {
    const children = hierarchies
      .filter(h => h.parent_role_id === hierarchy.role_id)
      .sort((a, b) => a.display_order - b.display_order)
    
    return (
      <div key={hierarchy.id} className="ml-4">
        <div className="flex items-center gap-2 py-2">
          {level > 0 && (
            <div className="flex items-center">
              {Array.from({ length: level }, (_, i) => (
                <div key={i} className="w-4 h-px bg-gray-300 mr-2" />
              ))}
              <ChevronRight className="h-4 w-4 text-gray-400 mr-1" />
            </div>
          )}
          
          <div className="flex items-center gap-2">
            <Circle className="h-3 w-3 text-blue-500" />
            <span className="font-medium text-gray-900">
              {hierarchy.role_name || roles.find(r => r.id === hierarchy.role_id)?.name || 'Unknown Role'}
            </span>
            <Badge variant="outline" className="text-xs">
              Level {hierarchy.hierarchy_level}
            </Badge>
          </div>
        </div>
        
        {children.map(child => renderNode(child, level + 1))}
      </div>
    )
  }

  const rootNodes = buildTree(hierarchies)

  if (rootNodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Users className="h-12 w-12 text-gray-400 mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">No Hierarchy Defined</h3>
        <p className="text-gray-600 text-center">
          Create role hierarchies to see the organizational structure here
        </p>
      </div>
    )
  }

  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-2">
          <h4 className="font-semibold text-gray-900 mb-4">Organizational Hierarchy</h4>
          {rootNodes.map(node => renderNode(node))}
        </div>
      </CardContent>
    </Card>
  )
}
