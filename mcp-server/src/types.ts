/**
 * Type definitions for the MCP CAD Server
 */

export interface ShapeParameters {
  type: 'cube' | 'sphere' | 'cylinder' | 'hollow-box' | 'pipe' | 'bracket'
  size?: number | [number, number, number]
  position?: [number, number, number]
  rotation?: [number, number, number]
  // Specific parameters for different shapes
  radius?: number
  height?: number
  segments?: number
  wallThickness?: number
  innerRadius?: number
  outerRadius?: number
}

export interface SceneInfo {
  shapes: Array<{
    id: string
    type: string
    position: [number, number, number]
    metadata?: {
      volume?: number
      numVertices?: number
      numTriangles?: number
    }
  }>
  totalShapes: number
  timestamp: number
}

export interface RenderResult {
  shapeId: string
  metadata: {
    volume?: number
    boundingBox?: {
      min: [number, number, number]
      max: [number, number, number]
    }
    numVertices?: number
    numTriangles?: number
  }
  screenshot: string // base64 encoded image
}

export interface WebSocketMessage {
  type: 'render_shape' | 'get_scene_info' | 'scene_info_response' | 'render_complete' | 'error'
  data?: ShapeParameters | SceneInfo | RenderResult | { message: string }
  id?: string
}
