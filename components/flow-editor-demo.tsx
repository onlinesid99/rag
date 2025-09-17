"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Network, ArrowRight, Users, MousePointer, Keyboard } from "lucide-react"

export function FlowEditorDemo() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Network className="h-5 w-5" />
          Flow Hierarchy Editor
        </CardTitle>
        <CardDescription>
          Create organizational hierarchies with a visual, drag-and-drop interface
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Features */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <h4 className="font-medium flex items-center gap-2">
              <MousePointer className="h-4 w-4" />
              Visual Interface
            </h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>• <strong>Click roles</strong> to add them to the canvas</li>
              <li>• Click and drag to move roles around</li>
              <li>• Drag empty canvas to pan around</li>
              <li>• Visual connections with arrows</li>
              <li>• Real-time hierarchy level display</li>
            </ul>
          </div>
          
          <div className="space-y-3">
            <h4 className="font-medium flex items-center gap-2">
              <Keyboard className="h-4 w-4" />
              Keyboard Shortcuts
            </h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>• <Badge variant="outline" className="text-xs">Ctrl+C</Badge> Start connection</li>
              <li>• <Badge variant="outline" className="text-xs">Delete</Badge> Remove selected role</li>
              <li>• <Badge variant="outline" className="text-xs">Escape</Badge> Cancel actions</li>
            </ul>
          </div>
        </div>

        {/* How it works */}
        <div className="space-y-4">
          <h4 className="font-medium">How to Use:</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
                <Users className="h-6 w-6 text-blue-600" />
              </div>
              <h5 className="font-medium text-sm">1. Add Roles</h5>
              <p className="text-xs text-gray-600">
                Click on available roles to add them to the canvas
              </p>
            </div>
            
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                <ArrowRight className="h-6 w-6 text-green-600" />
              </div>
              <h5 className="font-medium text-sm">2. Create Connections</h5>
              <p className="text-xs text-gray-600">
                Click the arrow button on a role, then click another role to connect
              </p>
            </div>
            
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mx-auto">
                <Network className="h-6 w-6 text-purple-600" />
              </div>
              <h5 className="font-medium text-sm">3. Save Hierarchy</h5>
              <p className="text-xs text-gray-600">
                Click "Save Hierarchy" to store your organizational structure
              </p>
            </div>
          </div>
        </div>

        {/* Example Hierarchy */}
        <div className="space-y-3">
          <h4 className="font-medium">Example Hierarchy:</h4>
          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">Level 0</Badge>
                <span>CEO</span>
              </div>
              <div className="ml-4 flex items-center gap-2">
                <Badge variant="outline" className="text-xs">Level 1</Badge>
                <span>CTO</span>
                <ArrowRight className="h-3 w-3 text-gray-400" />
                <span className="text-gray-500">reports to CEO</span>
              </div>
              <div className="ml-4 flex items-center gap-2">
                <Badge variant="outline" className="text-xs">Level 1</Badge>
                <span>CFO</span>
                <ArrowRight className="h-3 w-3 text-gray-400" />
                <span className="text-gray-500">reports to CEO</span>
              </div>
              <div className="ml-8 flex items-center gap-2">
                <Badge variant="outline" className="text-xs">Level 2</Badge>
                <span>Manager</span>
                <ArrowRight className="h-3 w-3 text-gray-400" />
                <span className="text-gray-500">reports to CTO</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
