#!/usr/bin/env node

/**
 * MCP Server for Web CAD
 *
 * Provides tools to control a web-based CAD application via WebSocket
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js'

import { WebSocketManager } from './websocket-manager.js'
import type { ShapeParameters } from './types.js'

// Initialize WebSocket manager
const wsManager = new WebSocketManager(8080)

// Define available tools
const TOOLS: Tool[] = [
  {
    name: 'render_shape',
    description: 'Render a 3D shape in the CAD viewer. Supports various primitive shapes and complex geometries.',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['cube', 'sphere', 'cylinder', 'hollow-box', 'pipe', 'bracket'],
          description: 'Type of shape to render'
        },
        size: {
          oneOf: [
            { type: 'number', description: 'Uniform size for all dimensions' },
            {
              type: 'array',
              items: { type: 'number' },
              minItems: 3,
              maxItems: 3,
              description: 'Size as [width, height, depth]'
            }
          ],
          description: 'Size of the shape. Can be a single number or [x, y, z] array'
        },
        position: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
          description: 'Position as [x, y, z]. Defaults to [0, 0, 0]'
        },
        rotation: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
          description: 'Rotation in degrees as [x, y, z]. Defaults to [0, 0, 0]'
        },
        radius: {
          type: 'number',
          description: 'Radius for sphere or cylinder shapes'
        },
        height: {
          type: 'number',
          description: 'Height for cylinder or pipe shapes'
        },
        segments: {
          type: 'number',
          description: 'Number of segments for curved surfaces (higher = smoother)'
        },
        wallThickness: {
          type: 'number',
          description: 'Wall thickness for hollow-box shape'
        },
        innerRadius: {
          type: 'number',
          description: 'Inner radius for pipe shape'
        },
        outerRadius: {
          type: 'number',
          description: 'Outer radius for pipe shape'
        }
      },
      required: ['type']
    }
  },
  {
    name: 'get_scene_info',
    description: 'Get information about the current CAD scene, including all rendered shapes and their metadata.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  }
]

// Create MCP server
const server = new Server(
  {
    name: 'web-cad-server',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {}
    }
  }
)

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: TOOLS
  }
})

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params

  try {
    switch (name) {
      case 'render_shape': {
        const params = args as unknown as ShapeParameters

        // Validate required fields
        if (!params.type) {
          throw new Error('Shape type is required')
        }

        // Set defaults
        const shapeParams: ShapeParameters = {
          type: params.type,
          size: params.size,
          position: params.position || [0, 0, 0],
          rotation: params.rotation || [0, 0, 0],
          radius: params.radius,
          height: params.height,
          segments: params.segments,
          wallThickness: params.wallThickness,
          innerRadius: params.innerRadius,
          outerRadius: params.outerRadius
        }

        // Send command to browser and wait for screenshot
        const result = await wsManager.renderShape(shapeParams)

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                success: true,
                message: `Rendered ${params.type} shape`,
                parameters: shapeParams,
                metadata: result.metadata
              }, null, 2)
            },
            {
              type: 'image',
              data: result.screenshot.split(',')[1], // Remove data:image/png;base64, prefix
              mimeType: 'image/png'
            }
          ]
        }
      }

      case 'get_scene_info': {
        const sceneInfo = await wsManager.requestSceneInfo()

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(sceneInfo, null, 2)
            }
          ]
        }
      }

      default:
        throw new Error(`Unknown tool: ${name}`)
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: false,
            error: errorMessage
          }, null, 2)
        }
      ],
      isError: true
    }
  }
})

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.error('\nShutting down MCP server...')
  wsManager.close()
  await server.close()
  process.exit(0)
})

process.on('SIGTERM', async () => {
  console.error('\nShutting down MCP server...')
  wsManager.close()
  await server.close()
  process.exit(0)
})

// Start the server
async function main() {
  console.error('Starting MCP CAD Server...')
  console.error('WebSocket server: ws://localhost:8080')
  console.error('Waiting for browser connection...')
  console.error('')

  const transport = new StdioServerTransport()
  await server.connect(transport)

  console.error('MCP server ready')
  console.error('')
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
