/**
 * WebSocket client for connecting to MCP server
 */

import { initManifold, getManifold } from './engine'
import {
  createHollowBox,
  createPipe,
  createBracket
} from './examples'
import * as THREE from 'three'

interface WebSocketMessage {
  type: 'render_shape' | 'get_scene_info' | 'scene_info_response' | 'error'
  data?: any
  id?: string
}

interface ShapeParameters {
  type: 'cube' | 'sphere' | 'cylinder' | 'hollow-box' | 'pipe' | 'bracket' |
        'drawing-point' | 'drawing-line' | 'drawing-polyline' | 'drawing-circle' | 'drawing-rectangle'
  size?: number | [number, number, number]
  position?: [number, number, number]
  rotation?: [number, number, number]
  radius?: number
  height?: number
  segments?: number
  wallThickness?: number
  innerRadius?: number
  outerRadius?: number
  // Drawing shape parameters
  points?: [number, number, number][]
  plane?: 'XY' | 'XZ' | 'YZ'
  mode?: '2D' | '3D'
}

export class WebSocketClient {
  private ws: WebSocket | null = null
  private scene: THREE.Scene
  private shapes: Map<string, { mesh: THREE.Mesh, type: string, params: ShapeParameters }> = new Map()
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 2000
  private renderer: THREE.WebGLRenderer | null = null
  private onShapesChanged?: () => void

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene
    if (renderer) {
      this.renderer = renderer
    }
  }

  /**
   * Set callback for when shapes change
   */
  public setOnShapesChanged(callback: () => void): void {
    this.onShapesChanged = callback
  }

  /**
   * Get all shapes for UI display
   */
  public getShapes(): Map<string, { mesh: THREE.Mesh, type: string, params: ShapeParameters }> {
    return this.shapes
  }

  /**
   * Manually add a shape to the scene tree (for non-MCP shapes like initial mesh)
   */
  public addShape(id: string, mesh: THREE.Mesh, type: string, params?: ShapeParameters): void {
    const defaultParams: ShapeParameters = params || {
      type: type as any,
      position: mesh.position.toArray() as [number, number, number],
      rotation: [
        THREE.MathUtils.radToDeg(mesh.rotation.x),
        THREE.MathUtils.radToDeg(mesh.rotation.y),
        THREE.MathUtils.radToDeg(mesh.rotation.z)
      ] as [number, number, number]
    }

    this.shapes.set(id, { mesh, type, params: defaultParams })

    // Notify UI that shapes changed
    if (this.onShapesChanged) {
      this.onShapesChanged()
    }

    console.log('✅ Manually added shape to Scene Tree:', id, type)
  }

  /**
   * Set the renderer for taking screenshots
   */
  public setRenderer(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer
  }

  /**
   * Connect to the MCP WebSocket server
   */
  public connect(url: string = 'ws://localhost:8080'): void {
    console.log('Connecting to MCP server at', url)

    try {
      this.ws = new WebSocket(url)

      this.ws.onopen = () => {
        console.log('Connected to MCP server')
        this.reconnectAttempts = 0
        this.sendSceneInfo()
      }

      this.ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data)
          this.handleMessage(message)
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error)
        }
      }

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error)
      }

      this.ws.onclose = () => {
        console.log('Disconnected from MCP server')
        this.ws = null
        this.attemptReconnect(url)
      }
    } catch (error) {
      console.error('Failed to connect to MCP server:', error)
      this.attemptReconnect(url)
    }
  }

  private attemptReconnect(url: string): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++
      console.log(`Reconnecting in ${this.reconnectDelay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`)
      setTimeout(() => this.connect(url), this.reconnectDelay)
    } else {
      console.warn('Max reconnection attempts reached. Please reload the page to reconnect.')
    }
  }

  private async handleMessage(message: WebSocketMessage): Promise<void> {
    console.log('📨 WebSocket message received:', message.type, message.data)

    switch (message.type) {
      case 'render_shape':
        console.log('🎨 Rendering shape from MCP:', message.data)
        await this.handleRenderShape(message.data as ShapeParameters, message.id)
        break

      case 'get_scene_info':
        this.sendSceneInfo()
        break

      case 'error':
        console.error('MCP server error:', message.data)
        break

      default:
        console.warn('Unknown message type:', message.type)
    }
  }

  private async handleRenderShape(params: ShapeParameters, id?: string): Promise<void> {
    console.log('Rendering shape:', params)

    try {
      await initManifold()

      let geometry: THREE.BufferGeometry
      let metadata: any

      // Create the shape based on type
      switch (params.type) {
        case 'cube': {
          const wasm = getManifold()!
          const size = Array.isArray(params.size) ? params.size : [params.size || 50, params.size || 50, params.size || 50]
          const manifold = wasm.Manifold.cube(size as [number, number, number], true)

          const mesh = manifold.getMesh()
          geometry = new THREE.BufferGeometry()

          const positions = new Float32Array(mesh.numVert * 3)
          for (let i = 0; i < mesh.numVert; i++) {
            positions[i * 3] = mesh.vertProperties[i * mesh.numProp]
            positions[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1]
            positions[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2]
          }

          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
          geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))
          geometry.computeVertexNormals()

          metadata = {
            volume: manifold.volume(),
            numVertices: mesh.numVert,
            numTriangles: mesh.triVerts.length / 3
          }

          manifold.delete()
          break
        }

        case 'sphere': {
          const wasm = getManifold()!
          const radius = params.radius || params.size as number || 30
          const segments = params.segments || 64
          const manifold = wasm.Manifold.sphere(radius, segments)

          const mesh = manifold.getMesh()
          geometry = new THREE.BufferGeometry()

          const positions = new Float32Array(mesh.numVert * 3)
          for (let i = 0; i < mesh.numVert; i++) {
            positions[i * 3] = mesh.vertProperties[i * mesh.numProp]
            positions[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1]
            positions[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2]
          }

          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
          geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))
          geometry.computeVertexNormals()

          metadata = {
            volume: manifold.volume(),
            numVertices: mesh.numVert,
            numTriangles: mesh.triVerts.length / 3
          }

          manifold.delete()
          break
        }

        case 'cylinder': {
          const wasm = getManifold()!
          const height = params.height || 100
          const radius = params.radius || params.size as number || 20
          const segments = params.segments || 64
          const manifold = wasm.Manifold.cylinder(height, radius, radius, segments)

          const mesh = manifold.getMesh()
          geometry = new THREE.BufferGeometry()

          const positions = new Float32Array(mesh.numVert * 3)
          for (let i = 0; i < mesh.numVert; i++) {
            positions[i * 3] = mesh.vertProperties[i * mesh.numProp]
            positions[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1]
            positions[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2]
          }

          geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
          geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))
          geometry.computeVertexNormals()

          metadata = {
            volume: manifold.volume(),
            numVertices: mesh.numVert,
            numTriangles: mesh.triVerts.length / 3
          }

          manifold.delete()
          break
        }

        case 'hollow-box': {
          const size = params.size as number || 100
          const wallThickness = params.wallThickness || 10
          const result = await createHollowBox(size, wallThickness)
          geometry = result.geometry
          metadata = result.metadata
          break
        }

        case 'pipe': {
          const height = params.height || 100
          const outerRadius = params.outerRadius || 20
          const innerRadius = params.innerRadius || 15
          const segments = params.segments || 64
          const result = await createPipe(height, outerRadius, innerRadius, segments)
          geometry = result.geometry
          metadata = result.metadata
          break
        }

        case 'bracket': {
          const result = await createBracket()
          geometry = result.geometry
          metadata = result.metadata
          break
        }

        default:
          console.warn('Unknown shape type:', params.type)
          return
      }

      // Create material
      const material = new THREE.MeshStandardMaterial({
        color: this.getRandomColor(),
        metalness: 0.3,
        roughness: 0.5
      })

      // Create mesh
      const mesh = new THREE.Mesh(geometry, material)

      // Apply transformations
      if (params.position) {
        mesh.position.set(...params.position)
      }
      if (params.rotation) {
        mesh.rotation.set(
          THREE.MathUtils.degToRad(params.rotation[0]),
          THREE.MathUtils.degToRad(params.rotation[1]),
          THREE.MathUtils.degToRad(params.rotation[2])
        )
      }

      // Add to scene
      this.scene.add(mesh)

      // Store reference with type and params
      if (id) {
        this.shapes.set(id, { mesh, type: params.type, params })
      }

      console.log('✅ Shape rendered successfully:', {
        type: params.type,
        position: mesh.position.toArray(),
        metadata
      })
      console.log(`📊 Total shapes in scene: ${this.shapes.size}`)

      // Notify UI that shapes changed
      if (this.onShapesChanged) {
        this.onShapesChanged()
      }

      // Send updated scene info
      this.sendSceneInfo()

      // Take screenshot and send back to MCP server
      await this.sendRenderComplete(id || 'unknown', metadata)

    } catch (error) {
      console.error('❌ Failed to render shape:', error)
    }
  }

  /**
   * Capture screenshot and send render completion with metadata
   */
  private async sendRenderComplete(shapeId: string, metadata: any): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return
    }

    if (!this.renderer) {
      console.warn('No renderer available for screenshot')
      return
    }

    try {
      // Wait a frame for the scene to render
      await new Promise(resolve => requestAnimationFrame(resolve))

      // Capture screenshot
      const screenshot = this.renderer.domElement.toDataURL('image/png')

      const message = {
        type: 'render_complete',
        id: shapeId,
        data: {
          shapeId,
          metadata,
          screenshot
        }
      }

      console.log('📸 Sending screenshot back to MCP server')
      this.ws.send(JSON.stringify(message))
    } catch (error) {
      console.error('Failed to capture screenshot:', error)
    }
  }

  private getRandomColor(): number {
    const colors = [
      0x3b82f6, // blue
      0x10b981, // green
      0xf59e0b, // amber
      0xef4444, // red
      0x8b5cf6, // purple
      0xec4899  // pink
    ]
    return colors[Math.floor(Math.random() * colors.length)]
  }

  private sendSceneInfo(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return
    }

    const shapes = Array.from(this.shapes.entries()).map(([id, { mesh, type }]) => {
      const geometry = mesh.geometry
      const position = mesh.position.toArray() as [number, number, number]
      const rotation = [
        THREE.MathUtils.radToDeg(mesh.rotation.x),
        THREE.MathUtils.radToDeg(mesh.rotation.y),
        THREE.MathUtils.radToDeg(mesh.rotation.z)
      ] as [number, number, number]

      return {
        id,
        type,
        position,
        rotation,
        metadata: {
          numVertices: geometry.attributes.position?.count || 0,
          numTriangles: geometry.index ? geometry.index.count / 3 : 0
        }
      }
    })

    const message: WebSocketMessage = {
      type: 'scene_info_response',
      data: {
        shapes,
        totalShapes: this.shapes.size,
        timestamp: Date.now()
      }
    }

    this.ws.send(JSON.stringify(message))
  }

  /**
   * Notify server that shapes have been updated (e.g., transformed)
   */
  public notifyShapesUpdated(): void {
    this.sendSceneInfo()
  }

  /**
   * Disconnect from the WebSocket server
   */
  public disconnect(): void {
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
  }

  /**
   * Clear all shapes from the scene
   */
  public clearShapes(): void {
    this.shapes.forEach(({ mesh }) => {
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      if (mesh.material instanceof THREE.Material) {
        mesh.material.dispose()
      }
    })
    this.shapes.clear()
    console.log('All shapes cleared')

    // Notify UI that shapes changed
    if (this.onShapesChanged) {
      this.onShapesChanged()
    }

    this.sendSceneInfo()
  }

  /**
   * Delete a specific shape
   */
  public deleteShape(id: string): void {
    const shape = this.shapes.get(id)
    if (shape) {
      this.scene.remove(shape.mesh)
      shape.mesh.geometry.dispose()
      if (shape.mesh.material instanceof THREE.Material) {
        shape.mesh.material.dispose()
      }
      this.shapes.delete(id)

      // Notify UI that shapes changed
      if (this.onShapesChanged) {
        this.onShapesChanged()
      }

      this.sendSceneInfo()
    }
  }

  /**
   * Create a shape directly (without WebSocket)
   */
  public async createShape(params: ShapeParameters, id?: string): Promise<void> {
    const shapeId = id || `shape-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`
    await this.handleRenderShape(params, shapeId)
  }
}
