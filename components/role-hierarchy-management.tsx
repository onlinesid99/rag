"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { 
  Plus, 
  Edit, 
  Trash2, 
  Save, 
  ArrowUp, 
  ArrowDown, 
  Loader2,
  CheckCircle,
  XCircle,
  Users,
  Network
} from "lucide-react"
import { HierarchyTree } from "./hierarchy-tree"

interface Role {
  id: number
  name: string
  description?: string
  organization_id: number
  is_system_role: boolean
  created_at: string
}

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

interface RoleHierarchyManagementProps {
  roles: Role[]
  onHierarchyUpdate?: () => void
  loading?: boolean
}

export function RoleHierarchyManagement({ 
  roles, 
  onHierarchyUpdate, 
  loading = false 
}: RoleHierarchyManagementProps) {
  const [hierarchies, setHierarchies] = useState<RoleHierarchy[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  
  // Form states
  const [editingHierarchy, setEditingHierarchy] = useState<RoleHierarchy | null>(null)
  const [newHierarchy, setNewHierarchy] = useState({
    role_id: '',
    parent_role_id: '',
    hierarchy_level: 0,
    display_order: 0
  })

  // Load hierarchies on component mount
  useEffect(() => {
    loadHierarchies()
  }, [])

  const loadHierarchies = async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/role-hierarchies')
      
      if (response.ok) {
        const data = await response.json()
        setHierarchies(data.hierarchies || [])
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

  const handleCreateHierarchy = async () => {
    if (!newHierarchy.role_id) {
      setErrorMessage('Please select a role')
      return
    }

    try {
      setIsSaving(true)
      setErrorMessage(null)

      const response = await fetch('/api/role-hierarchies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role_id: parseInt(newHierarchy.role_id),
          parent_role_id: newHierarchy.parent_role_id && newHierarchy.parent_role_id !== 'none' ? parseInt(newHierarchy.parent_role_id) : null,
          hierarchy_level: newHierarchy.hierarchy_level,
          display_order: newHierarchy.display_order
        })
      })

      if (response.ok) {
        const result = await response.json()
        setHierarchies(prev => [...prev, result.hierarchy])
        setNewHierarchy({ role_id: '', parent_role_id: '', hierarchy_level: 0, display_order: 0 })
        setSuccessMessage('Role hierarchy created successfully!')
        setTimeout(() => setSuccessMessage(null), 3000)
        onHierarchyUpdate?.()
      } else {
        const error = await response.json()
        setErrorMessage(error.message || 'Failed to create role hierarchy')
      }
    } catch (error) {
      console.error('Failed to create hierarchy:', error)
      setErrorMessage('Failed to create role hierarchy')
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdateHierarchy = async (hierarchyId: number, updates: Partial<RoleHierarchy>) => {
    try {
      setIsSaving(true)
      setErrorMessage(null)

      const response = await fetch(`/api/role-hierarchies/${hierarchyId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updates)
      })

      if (response.ok) {
        const result = await response.json()
        setHierarchies(prev => prev.map(h => h.id === hierarchyId ? result.hierarchy : h))
        setEditingHierarchy(null)
        setSuccessMessage('Role hierarchy updated successfully!')
        setTimeout(() => setSuccessMessage(null), 3000)
        onHierarchyUpdate?.()
      } else {
        const error = await response.json()
        setErrorMessage(error.message || 'Failed to update role hierarchy')
      }
    } catch (error) {
      console.error('Failed to update hierarchy:', error)
      setErrorMessage('Failed to update role hierarchy')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteHierarchy = async (hierarchyId: number) => {
    if (!confirm('Are you sure you want to delete this role hierarchy entry?')) {
      return
    }

    try {
      setIsSaving(true)
      setErrorMessage(null)

      const response = await fetch(`/api/role-hierarchies/${hierarchyId}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        setHierarchies(prev => prev.filter(h => h.id !== hierarchyId))
        setSuccessMessage('Role hierarchy deleted successfully!')
        setTimeout(() => setSuccessMessage(null), 3000)
        onHierarchyUpdate?.()
      } else {
        const error = await response.json()
        setErrorMessage(error.message || 'Failed to delete role hierarchy')
      }
    } catch (error) {
      console.error('Failed to delete hierarchy:', error)
      setErrorMessage('Failed to delete role hierarchy')
    } finally {
      setIsSaving(false)
    }
  }

  // Get role name by ID
  const getRoleName = (roleId: number) => {
    return roles.find(r => r.id === roleId)?.name || 'Unknown Role'
  }

  // Get available parent roles (roles that are not already children of the current role)
  const getAvailableParentRoles = (currentRoleId?: number) => {
    return roles.filter(role => {
      if (currentRoleId && role.id === currentRoleId) return false
      // Add more complex logic here if needed to prevent circular hierarchies
      return true
    })
  }

  const moveHierarchy = async (hierarchyId: number, direction: 'up' | 'down') => {
    const hierarchy = hierarchies.find(h => h.id === hierarchyId)
    if (!hierarchy) return

    const sortedHierarchies = [...hierarchies].sort((a, b) => a.display_order - b.display_order)
    const currentIndex = sortedHierarchies.findIndex(h => h.id === hierarchyId)
    
    if (direction === 'up' && currentIndex > 0) {
      const newOrder = sortedHierarchies[currentIndex].display_order
      const prevOrder = sortedHierarchies[currentIndex - 1].display_order
      
      await handleUpdateHierarchy(hierarchyId, { display_order: prevOrder })
      await handleUpdateHierarchy(sortedHierarchies[currentIndex - 1].id, { display_order: newOrder })
    } else if (direction === 'down' && currentIndex < sortedHierarchies.length - 1) {
      const newOrder = sortedHierarchies[currentIndex].display_order
      const nextOrder = sortedHierarchies[currentIndex + 1].display_order
      
      await handleUpdateHierarchy(hierarchyId, { display_order: nextOrder })
      await handleUpdateHierarchy(sortedHierarchies[currentIndex + 1].id, { display_order: newOrder })
    }
  }

  // Sort hierarchies by display order
  const sortedHierarchies = [...hierarchies].sort((a, b) => a.display_order - b.display_order)

  if (loading || isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading role hierarchies...</span>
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

      {/* Create New Hierarchy Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" />
            Create Role Hierarchy
          </CardTitle>
          <CardDescription>
            Define the organizational hierarchy by setting parent-child relationships between roles
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="role-select">Role</Label>
              <Select
                value={newHierarchy.role_id}
                onValueChange={(value) => setNewHierarchy(prev => ({ ...prev, role_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id.toString()}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="parent-role-select">Parent Role (Optional)</Label>
              <Select
                value={newHierarchy.parent_role_id}
                onValueChange={(value) => setNewHierarchy(prev => ({ ...prev, parent_role_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select parent role (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No parent (Top level)</SelectItem>
                  {getAvailableParentRoles().map((role) => (
                    <SelectItem key={role.id} value={role.id.toString()}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="hierarchy-level">Hierarchy Level</Label>
              <Input
                id="hierarchy-level"
                type="number"
                min="0"
                value={newHierarchy.hierarchy_level}
                onChange={(e) => setNewHierarchy(prev => ({ ...prev, hierarchy_level: parseInt(e.target.value) || 0 }))}
                placeholder="0"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="display-order">Display Order</Label>
              <Input
                id="display-order"
                type="number"
                min="0"
                value={newHierarchy.display_order}
                onChange={(e) => setNewHierarchy(prev => ({ ...prev, display_order: parseInt(e.target.value) || 0 }))}
                placeholder="0"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button 
              onClick={handleCreateHierarchy}
              disabled={isSaving || !newHierarchy.role_id}
              className="flex-1"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Hierarchy
                </>
              )}
            </Button>
            
            <Button 
              variant="outline"
              onClick={() => setNewHierarchy({ role_id: '', parent_role_id: '', hierarchy_level: 0, display_order: 0 })}
              disabled={isSaving}
            >
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Hierarchy Tree Visualization */}
      <HierarchyTree hierarchies={hierarchies} roles={roles} />

      {/* Hierarchies List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-5 w-5" />
            Role Hierarchies (Detailed View)
          </CardTitle>
          <CardDescription>
            Manage individual hierarchy entries and their properties
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sortedHierarchies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Users className="h-12 w-12 text-gray-400 mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No Hierarchies Defined</h3>
              <p className="text-gray-600 text-center">
                Create role hierarchies to define organizational structure and access levels
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {sortedHierarchies.map((hierarchy) => (
                <div
                  key={hierarchy.id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg bg-gray-50"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        Level {hierarchy.hierarchy_level}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        Order {hierarchy.display_order}
                      </Badge>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{getRoleName(hierarchy.role_id)}</span>
                      {hierarchy.parent_role_id && (
                        <>
                          <span className="text-gray-400">→</span>
                          <span className="text-gray-600">{getRoleName(hierarchy.parent_role_id)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => moveHierarchy(hierarchy.id, 'up')}
                      disabled={isSaving}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => moveHierarchy(hierarchy.id, 'down')}
                      disabled={isSaving}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingHierarchy(hierarchy)}
                      disabled={isSaving}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteHierarchy(hierarchy.id)}
                      disabled={isSaving}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
