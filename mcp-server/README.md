# MCP CAD Server

Model Context Protocol (MCP) server for controlling the Web CAD application via AI assistants like Claude Desktop.

## Features

- **render_shape** - Render 3D shapes in the browser CAD viewer
- **get_scene_info** - Get information about the current scene

## Architecture

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   Claude    │◄──MCP──►│  MCP Server  │◄──WS───►│   Browser   │
│   Desktop   │         │   (Node.js)  │         │  (Vite App) │
└─────────────┘         └──────────────┘         └─────────────┘
```

The MCP server acts as a bridge between Claude Desktop and the browser CAD application:

1. **Claude Desktop** communicates with the MCP server via stdio (MCP protocol)
2. **MCP Server** translates MCP tool calls to WebSocket messages
3. **Browser** receives WebSocket messages and renders the 3D shapes

## Installation

```bash
cd mcp-server
npm install
```

## Development

```bash
# Run in development mode with auto-reload
npm run dev
```

## Configuration

Add this to your Claude Desktop config (`%APPDATA%\Claude\claude_desktop_config.json` on Windows):

```json
{
  "mcpServers": {
    "web-cad": {
      "command": "node",
      "args": [
        "/absolute/path/to/web-cad/mcp-server/dist/index.js"
      ]
    }
  }
}
```

Or for development with tsx:

```json
{
  "mcpServers": {
    "web-cad": {
      "command": "npx",
      "args": [
        "tsx",
        "/absolute/path/to/web-cad/mcp-server/src/index.ts"
      ]
    }
  }
}
```

## Usage

### Start the Browser Application

First, start the Vite dev server:

```bash
cd ..
npm run dev
```

Open http://localhost:3000 in your browser.

### Start Claude Desktop

Launch Claude Desktop. It will automatically start the MCP server.

### Use the Tools

In Claude Desktop, you can now use natural language to control the CAD application:

**Examples:**

> "Render a blue sphere at position [50, 0, 0]"

Claude will call:
```typescript
render_shape({
  type: "sphere",
  radius: 30,
  position: [50, 0, 0]
})
```

> "Create a hollow box with wall thickness of 5"

Claude will call:
```typescript
render_shape({
  type: "hollow-box",
  size: 100,
  wallThickness: 5
})
```

> "What shapes are currently in the scene?"

Claude will call:
```typescript
get_scene_info()
```

## Available Tools

### render_shape

Render a 3D shape in the browser CAD viewer.

**Parameters:**

- `type` (required): Shape type
  - `cube` - Basic cube/box
  - `sphere` - Sphere
  - `cylinder` - Cylinder
  - `hollow-box` - Cube with hollow interior
  - `pipe` - Cylindrical pipe
  - `bracket` - Pre-designed mounting bracket

- `size`: Number or [x, y, z] array for dimensions
- `position`: [x, y, z] position in 3D space (default: [0, 0, 0])
- `rotation`: [x, y, z] rotation in degrees (default: [0, 0, 0])
- `radius`: Radius for sphere/cylinder
- `height`: Height for cylinder/pipe
- `segments`: Number of segments for smooth curves (default: 64)
- `wallThickness`: Wall thickness for hollow-box
- `innerRadius`: Inner radius for pipe
- `outerRadius`: Outer radius for pipe

**Examples:**

```typescript
// Simple cube
{
  "type": "cube",
  "size": 50,
  "position": [0, 0, 0]
}

// Sphere with custom segments
{
  "type": "sphere",
  "radius": 40,
  "segments": 100,
  "position": [100, 0, 0]
}

// Cylinder
{
  "type": "cylinder",
  "height": 80,
  "radius": 20,
  "segments": 32
}

// Hollow box
{
  "type": "hollow-box",
  "size": 100,
  "wallThickness": 10
}

// Pipe
{
  "type": "pipe",
  "height": 150,
  "outerRadius": 25,
  "innerRadius": 20
}
```

### get_scene_info

Get information about the current CAD scene.

**Returns:**

```typescript
{
  shapes: [
    {
      id: "uuid",
      type: "sphere",
      position: [50, 0, 0],
      metadata: {
        volume: 113097.33,
        numVertices: 2562,
        numTriangles: 5120
      }
    }
  ],
  totalShapes: 1,
  timestamp: 1234567890
}
```

## WebSocket Protocol

The MCP server communicates with the browser via WebSocket on port 8080.

**Message Format:**

```typescript
interface WebSocketMessage {
  type: 'render_shape' | 'get_scene_info' | 'scene_info_response' | 'error'
  data?: ShapeParameters | SceneInfo | { message: string }
  id?: string
}
```

**Example Messages:**

```json
{
  "type": "render_shape",
  "id": "abc-123",
  "data": {
    "type": "sphere",
    "radius": 30,
    "position": [50, 0, 0]
  }
}
```

```json
{
  "type": "get_scene_info",
  "id": "xyz-456"
}
```

## Development

### Project Structure

```
mcp-server/
├── src/
│   ├── index.ts              # Main MCP server
│   ├── websocket-manager.ts  # WebSocket server for browser communication
│   └── types.ts              # TypeScript type definitions
├── package.json
├── tsconfig.json
└── README.md
```

### Building

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

### Testing

1. Start the browser app: `npm run dev` (in root directory)
2. Start the MCP server: `npm run dev` (in mcp-server directory)
3. Open http://localhost:3000
4. Use a tool like `wscat` to test WebSocket messages:

```bash
npx wscat -c ws://localhost:8080

# Send a message
{"type":"render_shape","data":{"type":"sphere","radius":30}}
```

## Troubleshooting

### Browser not connecting to WebSocket

- Make sure the browser app is running (`npm run dev` in root)
- Check that nothing else is using port 8080
- Check browser console for WebSocket errors

### Claude Desktop not seeing the server

- Make sure the path in `claude_desktop_config.json` is correct
- Try absolute paths instead of relative paths
- Check Claude Desktop logs (Help → View Logs)

### Shapes not rendering

- Check browser console for JavaScript errors
- Make sure Manifold WASM loaded successfully
- Verify WebSocket connection is established

## License

ISC
