import { getDatabasePool } from './database'
import { UserRepository } from './repositories/user-repository'
import { CollectionsRepository } from './repositories/collections-repository'
import { RolesRepository } from './repositories/roles-repository'
import { CollectionsPermissionsRepository } from './repositories/collections-permissions-repository'

/**
 * Assign a role to a user and apply permissions to all collections
 */
export async function assignUserToRole(
  userId: number, 
  roleId: number, 
  organizationId: number
): Promise<{ success: boolean; message: string }> {
  try {
    const pool = getDatabasePool()
    const userRepo = new UserRepository(pool)
    const collectionsRepo = new CollectionsRepository(pool)
    const rolesRepo = new RolesRepository(pool)
    const collectionsPermissionsRepo = new CollectionsPermissionsRepository(pool)

    // Get the role details
    const role = await rolesRepo.getRoleById(roleId)
    if (!role) {
      return { success: false, message: 'Role not found' }
    }

    // Verify the role belongs to the organization
    if (role.organization_id !== organizationId) {
      return { success: false, message: 'Role does not belong to this organization' }
    }

    // Assign the role to the user
    const updatedUser = await userRepo.assignRoleToUser(userId, roleId)
    if (!updatedUser) {
      return { success: false, message: 'Failed to assign role to user' }
    }

    // Get all collections for this organization
    const collections = await collectionsRepo.getCollectionsByOrganization(organizationId)
    
    // Assign role permissions to all collections
    for (const collection of collections) {
      await collectionsPermissionsRepo.upsertCollectionPermissions({
        collection_id: collection.id,
        role_id: roleId,
        permissions: ['collection_read', 'user_view'], // Basic permissions for now
        permission_categories: {
          collection: ['collection_read'],
          user: ['user_view']
        }
      })
    }

    console.log(`Successfully assigned role ${role.name} to user ${userId} for ${collections.length} collections`)
    
    return { 
      success: true, 
      message: `User assigned to ${role.name} role with access to ${collections.length} collections` 
    }

  } catch (error) {
    console.error('Error assigning role to user:', error)
    return { success: false, message: 'Internal server error during role assignment' }
  }
}

/**
 * Assign default member role to a user
 */
export async function assignDefaultMemberRole(
  userId: number, 
  organizationId: number
): Promise<{ success: boolean; message: string }> {
  try {
    const pool = getDatabasePool()
    const rolesRepo = new RolesRepository(pool)

    // Find the member role for this organization
    const memberRole = await rolesRepo.getRoleByName('member', organizationId)
    if (!memberRole) {
      return { success: false, message: 'Default member role not found' }
    }

    return await assignUserToRole(userId, memberRole.id, organizationId)

  } catch (error) {
    console.error('Error assigning default member role:', error)
    return { success: false, message: 'Internal server error during default role assignment' }
  }
}
