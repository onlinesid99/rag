"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Cloud, ArrowRight, Loader2 } from "lucide-react"

export default function SetupAWSPage() {
  const router = useRouter()
  const { user } = useUser()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    awsAccessKeyId: "",
    awsSecretAccessKey: "",
    awsRegion: "",
    s3BucketName: "",
    bedrockModelId: ""
  })

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleSkip = async () => {
    setIsSubmitting(true)

    try {
      if (user) {
        await user.update({
          unsafeMetadata: {
            ...user.unsafeMetadata,
            awsSetupCompleted: false,
            awsSetupSkipped: true,
            awsSetupSkippedAt: new Date().toISOString()
          }
        })
      }

      
      const previousTab = localStorage.getItem('collections-manage-active-tab')
      if (previousTab) {
        router.push(`/collections/manage?tab=${previousTab}`)
      } else {
        router.push('/')
      }
    } catch (error) {
      console.error('Failed to skip AWS setup:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      // Save AWS configuration data
      
      // Update Clerk user metadata to mark setup as completed
      if (user) {
        await user.update({
          unsafeMetadata: {
            ...user.unsafeMetadata,
            awsSetupCompleted: true,
            awsSetupSkipped: false,
            awsConfig: {
              region: formData.awsRegion,
              s3BucketName: formData.s3BucketName,
              bedrockModelId: formData.bedrockModelId,
            }
          }
        })
      }

      const previousTab = localStorage.getItem('collections-manage-active-tab')
      if (previousTab) {
        router.push(`/collections/manage?tab=${previousTab}`)
      } else {
        router.push('/')
      }
    } catch (error) {
      console.error('Failed to complete AWS setup:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-2xl shadow-xl border-0">
        <CardHeader className="text-center bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-t-lg">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Cloud className="h-8 w-8" />
            <div>
              <CardTitle className="text-2xl">AWS Setup</CardTitle>
              <CardDescription className="text-blue-100">
                Configure your AWS services for the RAG Assistant
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="awsAccessKeyId" className="text-sm font-medium">
                  AWS Access Key ID
                </Label>
                <Input
                  id="awsAccessKeyId"
                  name="awsAccessKeyId"
                  type="password"
                  placeholder="AKIAIOSFODNN7EXAMPLE"
                  value={formData.awsAccessKeyId}
                  onChange={handleInputChange}
                  className="h-12"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="awsSecretAccessKey" className="text-sm font-medium">
                  AWS Secret Access Key
                </Label>
                <Input
                  id="awsSecretAccessKey"
                  name="awsSecretAccessKey"
                  type="password"
                  placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
                  value={formData.awsSecretAccessKey}
                  onChange={handleInputChange}
                  className="h-12"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="awsRegion" className="text-sm font-medium">
                  AWS Region
                </Label>
                <Input
                  id="awsRegion"
                  name="awsRegion"
                  placeholder="us-east-1"
                  value={formData.awsRegion}
                  onChange={handleInputChange}
                  className="h-12"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="s3BucketName" className="text-sm font-medium">
                  S3 Bucket Name
                </Label>
                <Input
                  id="s3BucketName"
                  name="s3BucketName"
                  placeholder="your-rag-documents-bucket"
                  value={formData.s3BucketName}
                  onChange={handleInputChange}
                  className="h-12"
                  required
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="bedrockModelId" className="text-sm font-medium">
                  Bedrock Model ID (Optional)
                </Label>
                <Input
                  id="bedrockModelId"
                  name="bedrockModelId"
                  placeholder="anthropic.claude-3-sonnet-20240229-v1:0"
                  value={formData.bedrockModelId}
                  onChange={handleInputChange}
                  className="h-12"
                />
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
                className="h-12 px-8 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all duration-200 flex items-center gap-2"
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
