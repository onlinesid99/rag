'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, Plus, X, Mail, CheckCircle, XCircle, Users } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface InvitationResult {
  email: string
  invitationId?: string
  status: 'success' | 'error'
  error?: string
}

interface PendingInvitation {
  id: string
  emailAddress: string
  status: string
  createdAt: number
  publicMetadata?: any
}

interface InviteUsersProps {
  loading?: boolean
}

interface Role {
  id: number
  name: string
  description?: string
  is_system_role: boolean
}

export function InviteUsers({ loading = false }: InviteUsersProps) {
  const [emails, setEmails] = useState<string[]>([''])
  const [redirectUrl, setRedirectUrl] = useState('')
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const [availableRoles, setAvailableRoles] = useState<Role[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [results, setResults] = useState<InvitationResult[]>([])
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitation[]>([])
  const [showResults, setShowResults] = useState(false)
  const { toast } = useToast()

  // Fetch available roles on component mount
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await fetch('/api/roles')
        const data = await response.json()
        if (data.success) {
          setAvailableRoles(data.roles)
        }
      } catch (error) {
        console.error('Error fetching roles:', error)
      }
    }
    fetchRoles()
  }, [])

  const addEmailField = () => {
    setEmails([...emails, ''])
  }

  const removeEmailField = (index: number) => {
    if (emails.length > 1) {
      setEmails(emails.filter((_, i) => i !== index))
    }
  }

  const updateEmail = (index: number, value: string) => {
    const newEmails = [...emails]
    newEmails[index] = value
    setEmails(newEmails)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const validEmails = emails.filter(email => email.trim() !== '')
    if (validEmails.length === 0) {
      toast({
        title: 'No emails provided',
        description: 'Please enter at least one email address.',
        variant: 'destructive'
      })
      return
    }

    setIsSubmitting(true)
    setShowResults(false)

    try {
      const response = await fetch('/api/invite-users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          emails: validEmails,
          redirectUrl: redirectUrl || undefined,
          roleId: selectedRoleId || undefined
        }),
      })

      const data = await response.json()

      if (data.success) {
        setResults(data.results || [])
        setShowResults(true)
        
        toast({
          title: 'Invitations sent!',
          description: data.message,
        })

        // Refresh pending invitations
        fetchPendingInvitations()
      } else {
        throw new Error(data.error || 'Failed to send invitations')
      }
    } catch (error: any) {
      console.error('Error sending invitations:', error)
      toast({
        title: 'Error sending invitations',
        description: error.message || 'Something went wrong. Please try again.',
        variant: 'destructive'
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const fetchPendingInvitations = async () => {
    try {
      const response = await fetch('/api/invite-users')
      const data = await response.json()
      
      if (data.success) {
        setPendingInvitations(data.invitations || [])
      }
    } catch (error) {
      console.error('Error fetching pending invitations:', error)
    }
  }

  const clearForm = () => {
    setEmails([''])
    setRedirectUrl('')
    setSelectedRoleId('')
    setResults([])
    setShowResults(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Invite Users</h2>
          <p className="text-gray-600">Send invitations to new users to join your organization</p>
        </div>
        <Button onClick={fetchPendingInvitations} variant="outline">
          <Users className="h-4 w-4 mr-2" />
          Refresh Pending
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Invite Form */}
        <Card>
          <CardHeader>
            <CardTitle>Send Invitations</CardTitle>
            <CardDescription>
              Enter email addresses to invite users to your organization
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="redirect-url">Redirect URL (Optional)</Label>
                <Input
                  id="redirect-url"
                  type="url"
                  value={redirectUrl}
                  onChange={(e) => setRedirectUrl(e.target.value)}
                  placeholder="https://your-app.com/welcome"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Where to redirect users after they accept the invitation. Defaults to homepage.
                </p>
              </div>

              <div>
                <Label htmlFor="role-select">Assign Role (Optional)</Label>
                <select
                  id="role-select"
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select a role (defaults to member)</option>
                  {availableRoles.map(role => (
                    <option key={role.id} value={role.id}>
                      {role.name} {role.is_system_role ? '(System)' : ''} - {role.description || 'No description'}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Choose a role to assign to the invited users. If no role is selected, they will get the default member role.
                </p>
              </div>

              <div>
                <Label>Email Addresses</Label>
                <div className="space-y-2 mt-2">
                  {emails.map((email, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => updateEmail(index, e.target.value)}
                        placeholder="user@example.com"
                        className="flex-1"
                      />
                      {emails.length > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => removeEmailField(index)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEmailField}
                  className="mt-2"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Email
                </Button>
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Send Invitations
                </Button>
                <Button type="button" variant="outline" onClick={clearForm}>
                  Clear
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Results */}
        {showResults && (
          <Card>
            <CardHeader>
              <CardTitle>Invitation Results</CardTitle>
              <CardDescription>
                Status of the invitations sent
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {results.map((result, index) => (
                  <div key={index} className="flex items-center justify-between p-2 border rounded">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span className="text-sm">{result.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {result.status === 'success' ? (
                        <>
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          <Badge variant="secondary" className="text-green-600">
                            Sent
                          </Badge>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 text-red-500" />
                          <Badge variant="destructive">
                            Failed
                          </Badge>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Pending Invitations */}
        {pendingInvitations.length > 0 && (
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>Pending Invitations</CardTitle>
              <CardDescription>
                Users who have been invited but haven't accepted yet
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {pendingInvitations.map((invitation) => (
                  <div key={invitation.id} className="flex items-center justify-between p-2 border rounded">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span className="text-sm">{invitation.emailAddress}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {invitation.status}
                      </Badge>
                      <span className="text-xs text-gray-500">
                        {new Date(invitation.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
