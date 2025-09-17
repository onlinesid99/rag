"use client"

import { useState, useEffect, Suspense } from "react"
import { useUser } from "@clerk/nextjs"
import { usePermissions } from "@/hooks/use-permissions"
import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { 
  Plus, 
  Settings, 
  Users, 
  Shield, 
  Loader2, 
  CheckCircle, 
  XCircle,
  Edit,
  Trash2,
  Save
} from "lucide-react"
import { PermissionMatrix } from "@/components/permission-matrix"
import { CollectionCard } from "@/components/collection-card"
import { RoleManagement } from "@/components/role-management"
import { InviteUsers } from "@/components/invite-users"
import { RoleHierarchyManagement } from "@/components/role-hierarchy-management"
import { FlowHierarchyEditor } from "@/components/flow-hierarchy-editor"
import { FlowEditorDemo } from "@/components/flow-editor-demo"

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
  source?: 'database' | 'clerk'
}

interface PermissionCategory {
  name: string
  permissions: string[]
}

function CollectionManagementPageInner() {
  const { user } = useUser()
  const { canManageCollections, isLoading: permissionsLoading } = usePermissions()
  const searchParams = useSearchParams()
  const router = useRouter()
  
  const [collections, setCollections] = useState<Collection[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [permissionCategories, setPermissionCategories] = useState<PermissionCategory[]>([])
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  
  // Tab state management
  const [activeTab, setActiveTab] = useState<string>('collections')

  // Form states
  const [newCollection, setNewCollection] = useState({
    name: '',
    description: ''
  })

  // Load data on component mount
  useEffect(() => {
    loadData()
  }, [])

  // Handle tab persistence from URL and localStorage
  useEffect(() => {
    // Check URL parameter first
    const tabFromUrl = searchParams.get('tab')
    if (tabFromUrl && ['collections', 'roles', 'hierarchy', 'access', 'invite'].includes(tabFromUrl)) {
      setActiveTab(tabFromUrl)
      return
    }

    // Fallback to localStorage
    const savedTab = localStorage.getItem('collections-manage-active-tab')
    if (savedTab && ['collections', 'roles', 'hierarchy', 'access', 'invite'].includes(savedTab)) {
      setActiveTab(savedTab)
    }
  }, [searchParams])

  // Handle tab change
  const handleTabChange = (value: string) => {
    setActiveTab(value)
    localStorage.setItem('collections-manage-active-tab', value)
    
    // Update URL without page reload
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', value)
    router.replace(`/collections/manage?${params.toString()}`, { scroll: false })
  }

  const loadData = async () => {
    try {
      setIsLoading(true)
      
      // Load collections, roles, and permissions in parallel
      const [collectionsRes, rolesRes, permissionsRes] = await Promise.all([
        fetch('/api/collections'),
        fetch('/api/roles'),
        fetch('/api/permissions')
      ])

      if (collectionsRes.ok) {
        const collectionsData = await collectionsRes.json()
        setCollections(collectionsData.collections || [])
      }

      if (rolesRes.ok) {
        const rolesData = await rolesRes.json()
        setRoles(rolesData.roles || [])
      }

      if (permissionsRes.ok) {
        const permissionsData = await permissionsRes.json()
        console.log('Loaded permission categories:', permissionsData.categories)
        setPermissionCategories(permissionsData.categories || [])
      }

    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateCollection = async () => {
    if (!newCollection.name.trim()) return

    try {
      setIsCreating(true)
      
      const response = await fetch('/api/collections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: newCollection.name,
          description: newCollection.description
        })
      })

      if (response.ok) {
        const result = await response.json()
        setCollections(prev => [result.collection, ...prev])
        
        // Clear form for next collection
        setNewCollection({ name: '', description: '' })
        
        // Show success message
        setSuccessMessage(`Collection "${result.collection.name}" created successfully!`)
        setTimeout(() => setSuccessMessage(null), 3000)
        
        // Create collection in Weaviate in background (don't wait)
        fetch('/api/create-collection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ collectionName: result.collection.name })
        }).catch(error => {
          console.warn('Failed to create collection in Weaviate:', error)
        })
        
        // Refresh collections to get updated Weaviate status
        setTimeout(() => loadData(), 2000)
      } else {
        const error = await response.json()
        alert(`Failed to create collection: ${error.message}`)
      }
    } catch (error) {
      console.error('Failed to create collection:', error)
      alert('Failed to create collection. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleSelectCollection = (collectionId: number) => {
    setSelectedCollectionId(collectionId)
  }

  const handleSavePermissions = async (collectionId: number, rolePermissions: Record<number, string[]>) => {
    try {
      setIsSaving(true)
      
      const response = await fetch(`/api/collections/${collectionId}/permissions`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ rolePermissions })
      })

      if (response.ok) {
        console.log('Permissions saved successfully')
        // Reload data to get updated permissions
        await loadData()
      } else {
        const error = await response.json()
        alert(`Failed to save permissions: ${error.message}`)
      }
    } catch (error) {
      console.error('Failed to save permissions:', error)
      alert('Failed to save permissions. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  // Role management functions
  const handleRoleCreate = async (roleData: Partial<Role>) => {
    try {
      const response = await fetch('/api/roles/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(roleData),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create role')
      }

      const result = await response.json()
      const newRole = result.role

      // Set default permissions for the new role on all collections
      if (newRole && collections.length > 0) {
        const defaultPermissions = [
          'collection_read',
          'user_view'
        ]

        for (const collection of collections) {
          try {
            await fetch(`/api/collections/${collection.id}/permissions`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                rolePermissions: {
                  [newRole.id]: defaultPermissions
                }
              })
            })
          } catch (error) {
            console.warn(`Failed to set default permissions for collection ${collection.id}:`, error)
          }
        }
      }

      // Refresh roles
      await loadData()
      setSuccessMessage('Role created successfully with default permissions!')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch (error) {
      console.error('Error creating role:', error)
      setSuccessMessage('')
    }
  }

  const handleRoleUpdate = async (roleId: number | string, roleData: Partial<Role>) => {
    try {
      const response = await fetch('/api/roles/update', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roleId,
          ...roleData,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to update role')
      }

      // Refresh roles
      await loadData()
      setSuccessMessage('Role updated successfully!')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch (error) {
      console.error('Error updating role:', error)
      setSuccessMessage('')
    }
  }

  const handleRoleDelete = async (roleId: number | string) => {
    try {
      const response = await fetch(`/api/roles/delete?roleId=${roleId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to delete role')
      }

      // Refresh roles
      await loadData()
      setSuccessMessage('Role deleted successfully!')
      setTimeout(() => setSuccessMessage(''), 3000)
    } catch (error) {
      console.error('Error deleting role:', error)
      setSuccessMessage('')
    }
  }

  // Check permissions
  if (permissionsLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Checking permissions...</span>
        </div>
      </div>
    )
  }

  if (!canManageCollections) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <div className="mb-4">
            <Settings className="h-16 w-16 text-gray-400 mx-auto" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600 mb-4">
            You don't have permission to manage collections.
          </p>
          <p className="text-sm text-gray-500">
            Contact your administrator to request access.
          </p>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading collections...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Collection Management</h1>
            <p className="text-gray-600">Create and manage collections with role-based permissions</p>
          </div>

          {/* Success Message */}
          {successMessage && (
            <div className="mb-6 p-4 bg-green-100 border border-green-400 text-green-700 rounded-lg">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-5 w-5" />
                <span>{successMessage}</span>
              </div>
            </div>
          )}

        <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="collections" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Collections
            </TabsTrigger>
            <TabsTrigger value="roles" className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Roles & Permissions
            </TabsTrigger>
            <TabsTrigger value="hierarchy" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Role Hierarchy
            </TabsTrigger>
            <TabsTrigger value="access" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Access Control
            </TabsTrigger>
            <TabsTrigger value="invite" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Invite Users
            </TabsTrigger>
          </TabsList>

          {/* Collections Tab */}
          <TabsContent value="collections" className="space-y-6">
            {/* Create Collection Form */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  Create New Collection
                </CardTitle>
                <CardDescription>
                  Create a new collection and set up role-based permissions
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="collection-name">Collection Name</Label>
                    <Input
                      id="collection-name"
                      placeholder="Enter collection name"
                      value={newCollection.name}
                      onChange={(e) => setNewCollection(prev => ({ ...prev, name: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collection-description">Description (Optional)</Label>
                    <Input
                      id="collection-description"
                      placeholder="Enter description"
                      value={newCollection.description}
                      onChange={(e) => setNewCollection(prev => ({ ...prev, description: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button 
                    onClick={handleCreateCollection}
                    disabled={isCreating || !newCollection.name.trim()}
                    className="flex-1"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4 mr-2" />
                        Create Collection
                      </>
                    )}
                  </Button>
                  
                  <Button 
                    variant="outline"
                    onClick={() => setNewCollection({ name: '', description: '' })}
                    disabled={isCreating}
                  >
                    Clear
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Collections List */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {collections.map((collection) => (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                />
              ))}
            </div>
          </TabsContent>

          {/* Roles & Permissions Tab */}
          <TabsContent value="roles" className="space-y-6">
            <RoleManagement
              roles={roles}
              onRoleCreate={handleRoleCreate}
              onRoleUpdate={handleRoleUpdate}
              onRoleDelete={handleRoleDelete}
              loading={isLoading}
            />
          </TabsContent>

          {/* Role Hierarchy Tab */}
          <TabsContent value="hierarchy" className="space-y-6">
            <FlowEditorDemo />
            <FlowHierarchyEditor
              roles={roles}
              onHierarchyUpdate={loadData}
              loading={isLoading}
            />
          </TabsContent>

          {/* Access Control Tab */}
          <TabsContent value="access" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Collection Access Control
                </CardTitle>
                <CardDescription>
                  Configure role-based permissions for collections
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Collection Selection Dropdown */}
                <div className="space-y-2">
                  <Label htmlFor="collection-select">Select Collection</Label>
                  <select
                    id="collection-select"
                    value={selectedCollectionId || ''}
                    onChange={(e) => setSelectedCollectionId(e.target.value ? parseInt(e.target.value) : null)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Choose a collection...</option>
                    {collections.map((collection) => (
                      <option key={collection.id} value={collection.id}>
                        {collection.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Permission Matrix */}
                {selectedCollectionId ? (
                  <PermissionMatrix
                    collection={collections.find(c => c.id === selectedCollectionId)!}
                    roles={roles}
                    permissionCategories={permissionCategories}
                    onSave={(rolePermissions: Record<number, string[]>) => handleSavePermissions(selectedCollectionId, rolePermissions)}
                    isSaving={isSaving}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center py-12">
                    <Shield className="h-12 w-12 text-gray-400 mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a Collection</h3>
                    <p className="text-gray-600 text-center">
                      Choose a collection from the dropdown above to configure its permissions
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Invite Users Tab */}
          <TabsContent value="invite" className="space-y-6">
            <InviteUsers loading={isLoading} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default function CollectionManagementPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
      <div className="flex items-center gap-2">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>Loading...</span>
      </div>
    </div>}>
      <CollectionManagementPageInner />
    </Suspense>
  )
}
    