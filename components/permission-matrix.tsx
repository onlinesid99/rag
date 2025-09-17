"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { 
  Save, 
  Loader2, 
  Shield, 
  Users,
  CheckCircle,
  XCircle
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

interface Role {
  id: number
  name: string
  description?: string
  organization_id: number
  is_system_role: boolean
  created_at: string
}

interface PermissionCategory {
  name: string
  permissions: string[]
}

interface RolePermissions {
  role_id: number
  role_name: string
  permissions: string[]
  permission_categories: Record<string, string[]>
}

interface PermissionMatrixProps {
  collection: Collection
  roles: Role[]
  permissionCategories: PermissionCategory[]
  onSave: (rolePermissions: Record<number, string[]>) => void
  isSaving: boolean
}

export function PermissionMatrix({
  collection,
  roles,
  permissionCategories,
  onSave,
  isSaving 
}: PermissionMatrixProps) {
  const [rolePermissions, setRolePermissions] = useState<Record<number, string[]>>({})
  const [hasChanges, setHasChanges] = useState(false)
  const [loading, setLoading] = useState(true)

  // Load existing permissions for this collection
  useEffect(() => {
    const loadPermissions = async () => {
      try {
        setLoading(true)
        const response = await fetch(`/api/collections/${collection.id}/permissions`)
        const data = await response.json()
        
        if (data.success && data.rolePermissions) {
          const initialPermissions: Record<number, string[]> = {}
          
          // Initialize with existing permissions
          data.rolePermissions.forEach((rolePerm: RolePermissions) => {
            initialPermissions[rolePerm.role_id] = [...rolePerm.permissions]
          })
          
          // Initialize roles that don't have permissions yet
          roles.forEach(role => {
            if (!initialPermissions[role.id]) {
              initialPermissions[role.id] = []
            }
          })
          
          setRolePermissions(initialPermissions)
        } else {
          // Initialize with empty permissions for all roles
          const initialPermissions: Record<number, string[]> = {}
          roles.forEach(role => {
            initialPermissions[role.id] = []
          })
          setRolePermissions(initialPermissions)
        }
      } catch (error) {
        console.error('Error loading permissions:', error)
        // Initialize with empty permissions for all roles
        const initialPermissions: Record<number, string[]> = {}
        roles.forEach(role => {
          initialPermissions[role.id] = []
        })
        setRolePermissions(initialPermissions)
      } finally {
        setLoading(false)
      }
    }

    if (collection.id) {
      if (roles.length > 0) {
        loadPermissions()
      } else {
        // If no roles, just set loading to false immediately
        setLoading(false)
      }
    }
  }, [collection.id, roles])

  const handlePermissionChange = (roleId: number, permission: string, checked: boolean) => {
    setRolePermissions(prev => {
      const currentPermissions = prev[roleId] || []
      let newPermissions: string[]
      
      if (checked) {
        newPermissions = [...currentPermissions, permission]
      } else {
        newPermissions = currentPermissions.filter(p => p !== permission)
      }
      
      const updated = { ...prev, [roleId]: newPermissions }
      
      // Check if there are changes by comparing with current state
      const hasChanges = Object.keys(updated).some(roleIdKey => {
        const roleIdNum = parseInt(roleIdKey)
        const current = updated[roleIdNum]?.sort() || []
        const original = prev[roleIdNum]?.sort() || []
        return JSON.stringify(original) !== JSON.stringify(current)
      })
      
      setHasChanges(hasChanges)
      
      return updated
    })
  }

  const handleSave = () => {
    onSave(rolePermissions)
    setHasChanges(false)
  }

  const handleReset = () => {
    // Reset to empty permissions for all roles
    const resetPermissions: Record<number, string[]> = {}
    roles.forEach(role => {
      resetPermissions[role.id] = []
    })
    setRolePermissions(resetPermissions)
    setHasChanges(false)
  }

  const getPermissionCount = (roleId: number) => {
    return rolePermissions[roleId]?.length || 0
  }

  const isPermissionChecked = (roleId: number, permission: string) => {
    return rolePermissions[roleId]?.includes(permission) || false
  }

  const getTotalPermissions = () => {
    return permissionCategories.reduce((total, category) => total + category.permissions.length, 0)
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading Permissions...
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            {roles.length === 0 
              ? "Loading roles and permissions..." 
              : "Loading role permissions for this collection..."
            }
          </p>
        </CardContent>
      </Card>
    )
  }

  // Debug logging
  console.log('PermissionMatrix - permissionCategories:', permissionCategories)
  console.log('PermissionMatrix - roles:', roles)
  console.log('PermissionMatrix - collection:', collection)

  if (!roles || roles.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Role Permissions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Users className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Roles Available</h3>
            <p className="text-muted-foreground mb-4 max-w-md">
              You need to create roles first before you can configure permissions for this collection.
            </p>
            <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 px-3 py-2 rounded-md">
              <XCircle className="h-4 w-4" />
              <span>Create roles first to manage permissions</span>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!permissionCategories || permissionCategories.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Role Permissions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">No permission categories available.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Role Permissions Matrix
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Configure permissions for each role in the "{collection.name}" collection
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Permission Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Role</th>
                  {permissionCategories.map(category => (
                    <th key={category.name} className="text-center p-2 font-medium min-w-[200px]">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-sm font-semibold capitalize">
                          {category.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {category.permissions.length} permissions
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="text-center p-2 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {roles.map(role => (
                  <tr key={role.id} className="border-b hover:bg-muted/50">
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <div className="font-medium">{role.name}</div>
                          {role.description && (
                            <div className="text-xs text-muted-foreground">
                              {role.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    {permissionCategories.map(category => (
                      <td key={category.name} className="p-2">
                        <div className="space-y-1">
                          {category.permissions.map(permission => (
                            <div key={permission} className="flex items-center space-x-2">
                              <Checkbox
                                id={`${role.id}-${permission}`}
                                checked={isPermissionChecked(role.id, permission)}
                                onCheckedChange={(checked) => 
                                  handlePermissionChange(role.id, permission, checked as boolean)
                                }
                              />
                              <label
                                htmlFor={`${role.id}-${permission}`}
                                className="text-xs cursor-pointer flex-1"
                              >
                                {permission.replace(/_/g, ' ')}
                              </label>
                            </div>
                          ))}
                        </div>
                      </td>
                    ))}
                    <td className="p-2 text-center">
                      <Badge variant="secondary">
                        {getPermissionCount(role.id)} / {getTotalPermissions()}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                disabled={isSaving}
              >
                Reset
              </Button>
              {hasChanges && (
                <div className="flex items-center gap-1 text-sm text-amber-600">
                  <XCircle className="h-4 w-4" />
                  Unsaved changes
                </div>
              )}
            </div>
            <Button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className="flex items-center gap-2"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isSaving ? 'Saving...' : 'Save Permissions'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}