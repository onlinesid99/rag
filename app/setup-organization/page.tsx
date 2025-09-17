"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Building2, ArrowRight, Loader2 } from "lucide-react"
import { createCollection } from "@/lib/collection-utils"

export default function SetupOrganizationPage() {
  const router = useRouter()
  const { user } = useUser()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    collectionName: ""
  })

  const organizationName = user?.organizationMemberships?.[0]?.organization?.name || "Your Organization"

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const organizationMemberships = user?.organizationMemberships || []
      const currentOrg = organizationMemberships[0]
      
      if (!currentOrg) {
        throw new Error('No organization found. Please join an organization first.')
      }

      const response = await fetch('/api/setup-organization', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationName: organizationName,
          collectionName: formData.collectionName,
          userRole: currentOrg.role,
          organizationId: currentOrg.organization.id
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to save organization details')
      }

      try {
        const collectionResult = await createCollection(formData.collectionName)
      } catch (collectionError) {
        console.warn('Error creating collection in Weaviate:', collectionError)
      }

      if (user) {
        await user.update({
          unsafeMetadata: {
            ...user.unsafeMetadata,
            orgSetupCompleted: true,
            orgSetupSkipped: false,
            organizationName: organizationName,
            defaultCollectionName: formData.collectionName
          }
        })
      }

      router.push('/setup-aws')
    } catch (error) {
      console.error('Failed to complete organization setup:', error)
      alert('Failed to save organization details. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSkip = async () => {
    setIsSubmitting(true)

    try {
      if (user) {
        await user.update({
          unsafeMetadata: {
            ...user.unsafeMetadata,
            orgSetupCompleted: false,
            orgSetupSkipped: true,
            orgSetupSkippedAt: new Date().toISOString()
          }
        })
      }

      router.push('/setup-aws')
    } catch (error) {
      console.error('Failed to skip organization setup:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-2xl shadow-xl border-0">
        <CardHeader className="text-center bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-t-lg">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Building2 className="h-8 w-8" />
            <div>
              <CardTitle className="text-2xl">Complete Setup for {organizationName}</CardTitle>
              <CardDescription className="text-purple-100">
                Create your first collection to get started
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="collectionName" className="text-sm font-medium">
                  Collection Name
                </Label>
                <Input
                  id="collectionName"
                  name="collectionName"
                  placeholder={`Enter collection name for ${organizationName}`}
                  value={formData.collectionName}
                  onChange={handleInputChange}
                  className="h-12"
                  required
                />
                <p className="text-sm text-gray-500">
                  This will be your default collection for storing documents in {organizationName}
                </p>
              </div>
            </div>

            <div className="flex justify-between pt-6 border-t">
              <Button
                type="button"
                onClick={handleSkip}
                disabled={isSubmitting}
                className="h-12 px-8 bg-gray-500 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all duration-200"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Skipping...
                  </>
                ) : (
                  'Skip for Now'
                )}
              </Button>
              
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-12 px-8 bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all duration-200 flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Save and Next
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
