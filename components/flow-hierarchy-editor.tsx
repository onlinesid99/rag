"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { 
  Plus, 
  Save, 
  Trash2, 
  Loader2,
  CheckCircle,
  XCircle,
  Users,
  Network,
  Move,
  ArrowUp,
  ArrowDown
} from "lucide-react"

interface Role {
  id: number
  name: string
  description?: string
  organization_id: number
  is_system_role: boolean
  created_at: string
}

interface FlowNode {
  id: string
  roleId: number
  roleName: string
  x: number
  y: number
  width: number
  height: number
  isSelected: boolean
}

interface FlowConnection {
  id: string
  fromNodeId: string
  toNodeId: string
  fromRoleId: number
  toRoleId: number
}

interface HierarchyEdge {
  id: number
  role_id: number
  parent_role_id?: number | null
}

interface FlowHierarchyEditorProps {
  roles: Role[]
  onHierarchyUpdate?: () => void
  loading?: boolean
}

export function FlowHierarchyEditor({ 
  roles, 
  onHierarchyUpdate, 
  loading = false 
}: FlowHierarchyEditorProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const [nodes, setNodes] = useState<FlowNode[]>([])
  const [connections, setConnections] = useState<FlowConnection[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [connectionStart, setConnectionStart] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [panStart, setPanStart] = useState({ x: 0, y: 0 })
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Load existing hierarchies and convert to flow nodes
  useEffect(() => {
    loadHierarchies()
  }, [])

  // Don't reload after successful save to preserve canvas positions
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  const loadHierarchies = async () => {
    // Don't reload if we just saved to preserve canvas positions
    if (hasUnsavedChanges === false && nodes.length > 0) {
      return
    }
    
    try {
      setIsLoading(true)
      const response = await fetch('/api/role-hierarchies')
      
      if (response.ok) {
        const data = await response.json()
        const hierarchies: HierarchyEdge[] = (data.hierarchies || []) as HierarchyEdge[]
        
        // Convert hierarchies to flow nodes and connections
        const flowNodes: FlowNode[] = []
        const flowConnections: FlowConnection[] = []
        
        // Only create nodes for roles that are part of a hierarchy
        const roleIdsInHierarchy = new Set<number>()
        hierarchies.forEach((hierarchy: HierarchyEdge) => {
          roleIdsInHierarchy.add(hierarchy.role_id)
          if (hierarchy.parent_role_id) {
            roleIdsInHierarchy.add(hierarchy.parent_role_id)
          }
        })
        
        // Create nodes only for roles in hierarchy
        roles.forEach((role, index) => {
          if (roleIdsInHierarchy.has(role.id)) {
            // Check if we have saved positions in localStorage
            const savedPositions = localStorage.getItem(`hierarchy-positions-${role.id}`)
            let x = 100 + (index % 3) * 200
            let y = 100 + Math.floor(index / 3) * 150
            
            if (savedPositions) {
              try {
                const positions = JSON.parse(savedPositions)
                x = positions.x || x
                y = positions.y || y
              } catch (e) {
                console.warn('Failed to parse saved positions for role', role.id)
              }
            }
            
            flowNodes.push({
              id: `node-${role.id}`,
              roleId: role.id,
              roleName: role.name,
              x: x,
              y: y,
              width: 150,
              height: 80,
              isSelected: false
            })
          }
        })
        
        // Create connections based on hierarchies
        hierarchies.forEach((hierarchy: HierarchyEdge, index: number) => {
          if (hierarchy.parent_role_id) {
            flowConnections.push({
              id: `conn-${hierarchy.id}`,
              fromNodeId: `node-${hierarchy.role_id}`,
              toNodeId: `node-${hierarchy.parent_role_id}`,
              fromRoleId: hierarchy.role_id,
              toRoleId: hierarchy.parent_role_id
            })
          }
        })
        
        setNodes(flowNodes)
        setConnections(flowConnections)
      } else {
        const error = await response.json()
        setErrorMessage(error.message || 'Failed to load role hierarchies')
      }
    } catch (error) {
      console.error('Failed to load hierarchies:', error)
      setErrorMessage('Failed to load role hierarchies')
    } finally {
      setIsLoading(false)
    }
  }

  const handleMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.preventDefault()
    e.stopPropagation()
    
    const node = nodes.find(n => n.id === nodeId)
    if (!node) return
    
    setIsDragging(true)
    setSelectedNode(nodeId)
    setDragStart({
      x: e.clientX - node.x,
      y: e.clientY - node.y
    })
    
    // Update node selection
    setNodes(prev => prev.map(n => ({
      ...n,
      isSelected: n.id === nodeId
    })))
  }

  const saveNodePosition = (nodeId: string, x: number, y: number) => {
    const node = nodes.find(n => n.id === nodeId)
    if (node) {
      localStorage.setItem(`hierarchy-positions-${node.roleId}`, JSON.stringify({ x, y }))
    }
  }

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging && selectedNode) {
      const newX = e.clientX - dragStart.x
      const newY = e.clientY - dragStart.y
      
      setNodes(prev => prev.map(node => 
        node.id === selectedNode 
          ? {
              ...node,
              x: newX,
              y: newY
            }
          : node
      ))
      
      // Save position to localStorage
      saveNodePosition(selectedNode, newX, newY)
    } else if (isPanning) {
      setCanvasOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      })
    }
  }, [isDragging, selectedNode, dragStart, isPanning, panStart, nodes])

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
    setSelectedNode(null)
    setIsPanning(false)
  }, [])

  // Canvas panning handlers
  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) { // Only pan when clicking on empty canvas
      setIsPanning(true)
      setPanStart({ x: e.clientX - canvasOffset.x, y: e.clientY - canvasOffset.y })
    }
  }, [canvasOffset])

  const handleCanvasMouseUp = useCallback(() => {
    setIsPanning(false)
  }, [])

  useEffect(() => {
    if (isDragging || isPanning) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
    }
    
    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging, isPanning, handleMouseMove, handleMouseUp])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isConnecting) {
          cancelConnection()
        } else if (selectedNode) {
          setSelectedNode(null)
          setNodes(prev => prev.map(n => ({ ...n, isSelected: false })))
        }
      } else if (e.key === 'Delete' && selectedNode) {
        deleteNode(selectedNode)
      } else if (e.key === 'c' && e.ctrlKey) {
        e.preventDefault()
        if (selectedNode) {
          startConnection(selectedNode)
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isConnecting, selectedNode])

  const handleNodeClick = (nodeId: string) => {
    if (isConnecting && connectionStart) {
      // Create connection
      if (connectionStart !== nodeId) {
        const fromNode = nodes.find(n => n.id === connectionStart)
        const toNode = nodes.find(n => n.id === nodeId)
        
        if (fromNode && toNode) {
          const newConnection: FlowConnection = {
            id: `conn-${Date.now()}`,
            fromNodeId: connectionStart,
            toNodeId: nodeId,
            fromRoleId: fromNode.roleId,
            toRoleId: toNode.roleId
          }
          
          setConnections(prev => [...prev, newConnection])
          setHasUnsavedChanges(true)
        }
      }
      
      setIsConnecting(false)
      setConnectionStart(null)
    } else {
      // Select node
      setNodes(prev => prev.map(n => ({
        ...n,
        isSelected: n.id === nodeId
      })))
    }
  }

  const startConnection = (nodeId: string) => {
    setIsConnecting(true)
    setConnectionStart(nodeId)
  }

  const cancelConnection = () => {
    setIsConnecting(false)
    setConnectionStart(null)
  }

  const deleteConnection = (connectionId: string) => {
    setConnections(prev => prev.filter(c => c.id !== connectionId))
  }

  const deleteNode = (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId)
    if (!node) return
    
    // Delete all connections involving this node
    setConnections(prev => prev.filter(c => 
      c.fromNodeId !== nodeId && c.toNodeId !== nodeId
    ))
    
    // Delete the node
    setNodes(prev => prev.filter(n => n.id !== nodeId))
  }

  const saveHierarchy = async () => {
    try {
      setIsSaving(true)
      setErrorMessage(null)
      
      // Convert flow data to hierarchy format with calculated levels
      const hierarchies = connections.map((conn, index) => {
        const fromNode = nodes.find(n => n.id === conn.fromNodeId)
        const toNode = nodes.find(n => n.id === conn.toNodeId)
        
        // Calculate hierarchy level based on the node level
        const hierarchyLevel = getNodeLevel(conn.fromNodeId)
        
        return {
          role_id: conn.fromRoleId,
          parent_role_id: conn.toRoleId,
          hierarchy_level: hierarchyLevel,
          display_order: index // Use connection order as display order
        }
      })
      
      // Clear existing hierarchies first
      const deleteResponse = await fetch('/api/role-hierarchies/clear', {
        method: 'DELETE'
      })
      
      if (!deleteResponse.ok) {
        throw new Error('Failed to clear existing hierarchies')
      }
      
      // Create new hierarchies
      for (const hierarchy of hierarchies) {
        const response = await fetch('/api/role-hierarchies', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(hierarchy)
        })
        
        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.message || 'Failed to create hierarchy')
        }
      }
      
      setSuccessMessage('Hierarchy saved successfully!')
      setTimeout(() => setSuccessMessage(null), 3000)
      
      // Mark as saved and don't reload to preserve canvas positions
      setHasUnsavedChanges(false)
      
      // Only update parent data, don't reload the canvas
      if (onHierarchyUpdate) {
        onHierarchyUpdate()
      }
      
    } catch (error) {
      console.error('Failed to save hierarchy:', error)
      setErrorMessage('Failed to save hierarchy')
    } finally {
      setIsSaving(false)
    }
  }

  const findEmptyPosition = (existingNodes: FlowNode[]): { x: number, y: number } => {
    const nodeWidth = 150
    const nodeHeight = 80
    const spacing = 20 // Minimum spacing between nodes
    const canvasPadding = 50
    
    // Start with a grid-based search
    const gridSize = 50
    const maxAttempts = 100
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Try different positions in a spiral pattern
      const ring = Math.floor(attempt / 8)
      const position = attempt % 8
      
      let x, y
      if (position === 0) {
        x = canvasPadding + ring * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing)
      } else if (position === 1) {
        x = canvasPadding + ring * (nodeWidth + spacing) + (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing)
      } else if (position === 2) {
        x = canvasPadding + ring * (nodeWidth + spacing) + 2 * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing)
      } else if (position === 3) {
        x = canvasPadding + ring * (nodeWidth + spacing) + 2 * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing) + (nodeHeight + spacing)
      } else if (position === 4) {
        x = canvasPadding + ring * (nodeWidth + spacing) + 2 * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing) + 2 * (nodeHeight + spacing)
      } else if (position === 5) {
        x = canvasPadding + ring * (nodeWidth + spacing) + (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing) + 2 * (nodeHeight + spacing)
      } else if (position === 6) {
        x = canvasPadding + ring * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing) + 2 * (nodeHeight + spacing)
      } else {
        x = canvasPadding + ring * (nodeWidth + spacing)
        y = canvasPadding + ring * (nodeHeight + spacing) + (nodeHeight + spacing)
      }
      
      // Check if this position collides with any existing node
      const hasCollision = existingNodes.some(node => {
        return !(x + nodeWidth + spacing <= node.x || 
                x >= node.x + node.width + spacing ||
                y + nodeHeight + spacing <= node.y || 
                y >= node.y + node.height + spacing)
      })
      
      if (!hasCollision) {
        return { x, y }
      }
    }
    
    // Fallback: place at a random position if no empty spot found
    return {
      x: canvasPadding + Math.random() * 300,
      y: canvasPadding + Math.random() * 200
    }
  }

  const addRoleNode = (role: Role) => {
    // Check if role is already in canvas
    const existingNode = nodes.find(n => n.roleId === role.id)
    if (existingNode) {
      // If already exists, just select it and scroll to it
      setSelectedNode(existingNode.id)
      setNodes(prev => prev.map(n => ({ ...n, isSelected: n.id === existingNode.id })))
      return
    }
    
    const position = findEmptyPosition(nodes)
    
    const newNode: FlowNode = {
      id: `node-${role.id}`,
      roleId: role.id,
      roleName: role.name,
      x: position.x,
      y: position.y,
      width: 150,
      height: 80,
      isSelected: false
    }
    
    // Save position to localStorage
    saveNodePosition(newNode.id, position.x, position.y)
    
    setNodes(prev => [...prev, newNode])
    setHasUnsavedChanges(true)
  }

  const autoArrangeNodes = () => {
    if (nodes.length === 0) return

    // Auto-arrange: place nodes in a grid with better spacing for larger canvas
    const cols = Math.ceil(Math.sqrt(nodes.length))
    const nodeWidth = 150
    const nodeHeight = 80
    const spacing = 100
    const startX = 100
    const startY = 100

    setNodes(prev => prev.map((node, index) => {
      const newX = startX + (index % cols) * (nodeWidth + spacing)
      const newY = startY + Math.floor(index / cols) * (nodeHeight + spacing)
      
      // Save new position to localStorage
      saveNodePosition(node.id, newX, newY)
      
      return {
        ...node,
        x: newX,
        y: newY
      }
    }))
  }

  const getNodeLevel = (nodeId: string) => {
    // Calculate hierarchy level based on connections
    const node = nodes.find(n => n.id === nodeId)
    if (!node) return 0
    
    // Count how many levels up this node is
    let level = 0
    let currentNodeId = nodeId
    
    while (true) {
      const connection = connections.find(c => c.fromNodeId === currentNodeId)
      if (!connection) break
      
      level++
      currentNodeId = connection.toNodeId
    }
    
    return level
  }

  const getConnectionPath = (connection: FlowConnection) => {
    const fromNode = nodes.find(n => n.id === connection.fromNodeId)
    const toNode = nodes.find(n => n.id === connection.toNodeId)
    
    if (!fromNode || !toNode) return ''
    
    const fromX = fromNode.x + fromNode.width / 2 + canvasOffset.x
    const fromY = fromNode.y + fromNode.height + canvasOffset.y
    const toX = toNode.x + toNode.width / 2 + canvasOffset.x
    const toY = toNode.y + canvasOffset.y
    
    // Calculate offset to avoid overlapping arrows
    const connectionsFromSameNode = connections.filter(c => c.fromNodeId === connection.fromNodeId)
    const connectionIndex = connectionsFromSameNode.findIndex(c => c.id === connection.id)
    const totalConnections = connectionsFromSameNode.length
    
    let offsetX = 0
    if (totalConnections > 1) {
      const spread = Math.min(20, totalConnections * 8) // Max 20px spread
      offsetX = (connectionIndex - (totalConnections - 1) / 2) * (spread / totalConnections)
    }
    
    // Create curved arrow path with offset
    const controlY = fromY + (toY - fromY) * 0.4
    const fromXOffset = fromX + offsetX
    const toXOffset = toX + offsetX
    
    return `M ${fromXOffset} ${fromY} Q ${fromXOffset} ${controlY} ${toXOffset} ${toY}`
  }

  if (loading || isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading hierarchy editor...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Success/Error Messages */}
      {successMessage && (
        <div className="p-4 bg-green-100 border border-green-400 text-green-700 rounded-lg">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5" />
            <span>{successMessage}</span>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5" />
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-5 w-5" />
            Flow Hierarchy Editor
          </CardTitle>
          <CardDescription>
            Drag roles to create hierarchy. Click and drag from one role to another to create connections.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setIsConnecting(!isConnecting)}
              variant={isConnecting ? "default" : "outline"}
              size="sm"
            >
              {isConnecting ? "Cancel Connection" : "Start Connection"}
            </Button>
            
            <Button
              onClick={autoArrangeNodes}
              disabled={nodes.length === 0}
              variant="outline"
              size="sm"
            >
              <Move className="h-4 w-4 mr-2" />
              Auto Arrange
            </Button>
            
            <Button
              onClick={() => setCanvasOffset({ x: 0, y: 0 })}
              variant="outline"
              size="sm"
            >
              <Network className="h-4 w-4 mr-2" />
              Reset View
            </Button>
            
            <Button
              onClick={() => {
                setNodes([])
                setConnections([])
                setCanvasOffset({ x: 0, y: 0 })
              }}
              variant="outline"
              size="sm"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Remove All
            </Button>
            
            <Button
              onClick={saveHierarchy}
              disabled={isSaving}
              size="sm"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Hierarchy
                </>
              )}
            </Button>
          </div>

          {/* Available Roles */}
          <div className="space-y-2">
            <h4 className="font-medium">Available Roles:</h4>
            <div className="flex flex-wrap gap-2">
              {roles.map(role => {
                const isInCanvas = nodes.some(n => n.roleId === role.id)
                return (
                  <Button
                    key={role.id}
                    onClick={() => !isInCanvas && addRoleNode(role)}
                    disabled={isInCanvas}
                    variant="outline"
                    size="sm"
                    className={isInCanvas ? "opacity-50" : ""}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    {role.name}
                    {isInCanvas && <Badge variant="secondary" className="ml-2">Added</Badge>}
                  </Button>
                )
              })}
            </div>
            <div className="text-xs text-gray-500 space-y-1">
              <p>• <strong>Click roles above</strong> to add them to the canvas</p>
              <p>• Drag roles to position them</p>
              <p>• Drag empty canvas to pan around</p>
              <p>• Click the arrow button or Ctrl+C to start connecting roles</p>
              <p>• Press Delete to remove selected role</p>
              <p>• Press Escape to cancel actions</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Flow Canvas */}
      <Card>
        <CardContent className="p-0">
          <div
            ref={canvasRef}
            className="relative w-full h-[600px] bg-gray-50 border-2 border-dashed border-gray-300 overflow-hidden cursor-grab active:cursor-grabbing"
            style={{ minHeight: '600px' }}
            onMouseDown={handleCanvasMouseDown}
            onMouseUp={handleCanvasMouseUp}
          >
            {/* SVG for connections */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{ zIndex: 1 }}
            >
              {connections.map(connection => (
                <g key={connection.id}>
                  <path
                    d={getConnectionPath(connection)}
                    stroke="#6B7280"
                    strokeWidth="1.5"
                    fill="none"
                    markerEnd="url(#arrowhead)"
                    opacity="0.7"
                  />
                </g>
              ))}
              
              {/* Arrow marker definition */}
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="8"
                  markerHeight="6"
                  refX="7"
                  refY="3"
                  orient="auto"
                >
                  <polygon
                    points="0 0, 8 3, 0 6"
                    fill="#6B7280"
                    opacity="0.7"
                  />
                </marker>
              </defs>
            </svg>

            {/* Role Nodes */}
            {nodes.map(node => (
              <div
                key={node.id}
                className={`absolute cursor-move select-none ${
                  node.isSelected ? 'ring-2 ring-blue-500' : ''
                } ${isConnecting ? 'cursor-crosshair' : ''}`}
                style={{
                  left: node.x + canvasOffset.x,
                  top: node.y + canvasOffset.y,
                  width: node.width,
                  height: node.height,
                  zIndex: 2
                }}
                onMouseDown={(e) => handleMouseDown(e, node.id)}
                onClick={() => handleNodeClick(node.id)}
              >
                <div className={`w-full h-full bg-white border-2 rounded-lg shadow-md flex flex-col items-center justify-center p-2 hover:shadow-lg transition-shadow ${
                  node.isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-300'
                }`}>
                  <div className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full mb-2">
                    {node.roleName || `Role ${node.roleId}` || 'Unknown Role'}
                  </div>
                  <div className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                    Level {getNodeLevel(node.id)}
                  </div>
                  
                  {/* Connection button */}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="absolute -top-2 -right-2 h-6 w-6 p-0"
                    onClick={(e) => {
                      e.stopPropagation()
                      startConnection(node.id)
                    }}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </Button>
                  
                  {/* Delete button */}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="absolute -top-2 -left-2 h-6 w-6 p-0 text-red-500 hover:text-red-700"
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteNode(node.id)
                    }}
                  >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
            ))}

            {/* Instructions */}
            {nodes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <Users className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                  <h3 className="text-lg font-semibold mb-2">No Roles Added</h3>
                  <p className="text-sm">Add roles from the list above to start building your hierarchy</p>
                </div>
              </div>
            )}

            {/* Connection Mode Indicator */}
            {isConnecting && (
              <div className="absolute top-4 left-4 bg-blue-100 border border-blue-300 rounded-lg p-3 shadow-lg">
                <div className="flex items-center gap-2 text-blue-700">
                  <ArrowUp className="h-4 w-4" />
                  <span className="text-sm font-medium">Connection Mode</span>
                </div>
                <p className="text-xs text-blue-600 mt-1">
                  Click on another role to create a connection
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={cancelConnection}
                  className="mt-2 text-xs"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Hierarchy Summary */}
      {nodes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Hierarchy Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Nodes ({nodes.length})</h4>
                <div className="space-y-1">
                  {nodes.map(node => (
                    <div key={node.id} className="flex items-center justify-between text-xs">
                      <span>{node.roleName}</span>
                      <Badge variant="outline" className="text-xs">
                        Level {getNodeLevel(node.id)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Connections ({connections.length})</h4>
                <div className="space-y-1">
                  {connections.map(connection => {
                    const fromNode = nodes.find(n => n.id === connection.fromNodeId)
                    const toNode = nodes.find(n => n.id === connection.toNodeId)
                    
                    return (
                      <div key={connection.id} className="flex items-center justify-between text-xs">
                        <span>
                          {fromNode?.roleName} → {toNode?.roleName}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteConnection(connection.id)}
                          className="text-red-500 hover:text-red-700 h-6 w-6 p-0"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
