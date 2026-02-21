/**
 * WebSocket Manager for browser communication
 */

import { WebSocketServer, WebSocket } from 'ws'
import type { WebSocketMessage, ShapeParameters, SceneInfo, RenderResult } from './types.js'

export class WebSocketManager {
  private wss: WebSocketServer
  private clients: Set<WebSocket> = new Set()
  private sceneInfo: SceneInfo = {
    shapes: [],
    totalShapes: 0,
    timestamp: Date.now()
  }
  private pendingRenders: Map<string, {
    resolve: (result: RenderResult) => void
    reject: (error: Error) => void
    timeout: NodeJS.Timeout
  }> = new Map()

  constructor(port: number = 8080) {
    this.wss = new WebSocketServer({ port })

    this.wss.on('connection', (ws: WebSocket) => {
      console.error('Browser client connected')
      this.clients.add(ws)

      ws.on('message', (data: Buffer | string) => {
        try {
          const dataStr = data.toString()

          // Ignore empty messages
          if (!dataStr || dataStr.trim().length === 0) {
            return
          }

          const message: WebSocketMessage = JSON.parse(dataStr)
          this.handleMessage(ws, message)
        } catch (error) {
          console.error('Failed to parse message:', error, 'Data:', data.toString().substring(0, 100))
          this.sendError(ws, 'Invalid message format')
        }
      })

      ws.on('close', () => {
        console.error('Browser client disconnected')
        this.clients.delete(ws)
      })

      ws.on('error', (error) => {
        console.error('WebSocket error:', error)
        this.clients.delete(ws)
      })

      // Send initial scene info to newly connected client
      this.sendSceneInfo(ws)
    })

    console.error(`WebSocket server listening on port ${port}`)
  }

  private handleMessage(ws: WebSocket, message: WebSocketMessage): void {
    switch (message.type) {
      case 'get_scene_info':
        this.sendSceneInfo(ws)
        break

      case 'scene_info_response':
        // Update our cached scene info from browser
        if (message.data) {
          this.sceneInfo = message.data as SceneInfo
          console.error('Scene info updated:', this.sceneInfo.totalShapes, 'shapes')
        }
        break

      case 'render_shape':
        // Forward render_shape commands to all OTHER clients (broadcast)
        console.error('Forwarding render_shape command to all clients:', message.data)
        this.clients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            this.send(client, message)
          }
        })
        break

      case 'render_complete':
        // Handle render completion with screenshot
        if (message.id && message.data) {
          const pending = this.pendingRenders.get(message.id)
          if (pending) {
            clearTimeout(pending.timeout)
            pending.resolve(message.data as RenderResult)
            this.pendingRenders.delete(message.id)
            console.error('Render complete received for shape:', message.id)
          }
        }
        break

      case 'error':
        console.error('Browser reported error:', message.data)
        break

      default:
        console.warn('Unknown message type:', message.type)
    }
  }

  private sendSceneInfo(ws: WebSocket): void {
    const message: WebSocketMessage = {
      type: 'get_scene_info',
      id: crypto.randomUUID()
    }
    this.send(ws, message)
  }

  private sendError(ws: WebSocket, errorMessage: string): void {
    const message: WebSocketMessage = {
      type: 'error',
      data: { message: errorMessage }
    }
    this.send(ws, message)
  }

  private send(ws: WebSocket, message: WebSocketMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message))
    }
  }

  /**
   * Broadcast a render_shape command and wait for screenshot
   */
  public async renderShape(params: ShapeParameters): Promise<RenderResult> {
    // Check if any clients are connected
    if (this.clients.size === 0) {
      throw new Error('No browser clients connected. Please open http://localhost:3000 in your browser.')
    }

    const message: WebSocketMessage = {
      type: 'render_shape',
      data: params,
      id: crypto.randomUUID()
    }

    console.error('Broadcasting render_shape command:', params)

    // Create promise to wait for render completion
    const resultPromise = new Promise<RenderResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRenders.delete(message.id!)
        reject(new Error('Render timeout - no screenshot received from browser. Make sure the browser at http://localhost:3000 is open and responsive.'))
      }, 10000) // 10 second timeout

      this.pendingRenders.set(message.id!, { resolve, reject, timeout })
    })

    // Broadcast to all clients
    this.clients.forEach((client) => {
      this.send(client, message)
    })

    // Update scene info
    this.sceneInfo.shapes.push({
      id: message.id!,
      type: params.type,
      position: params.position || [0, 0, 0],
      metadata: {}
    })
    this.sceneInfo.totalShapes++
    this.sceneInfo.timestamp = Date.now()

    // Wait for browser to send back screenshot
    return resultPromise
  }

  /**
   * Request scene info from all connected clients
   */
  public async requestSceneInfo(): Promise<SceneInfo> {
    // Request fresh scene info from all clients
    this.clients.forEach((client) => {
      this.sendSceneInfo(client)
    })

    // Wait a bit for responses and return cached info
    await new Promise(resolve => setTimeout(resolve, 100))
    return this.sceneInfo
  }

  /**
   * Get current cached scene info
   */
  public getSceneInfo(): SceneInfo {
    return this.sceneInfo
  }

  /**
   * Close the WebSocket server
   */
  public close(): void {
    this.clients.forEach((client) => {
      client.close()
    })
    this.wss.close()
  }
}
