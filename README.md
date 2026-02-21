# Web CAD
[![Web CAD Demo](https://img.youtube.com/vi/nfqXQRgqhy0/maxresdefault.jpg)](https://www.youtube.com/watch?v=nfqXQRgqhy0)
A web-based CAD application using Vite, TypeScript, Three.js, and Manifold-3D.

## Project Structure

```
web-cad/
├── src/
│   ├── main.ts            # Main application entry point with Three.js scene
│   ├── engine.ts          # Manifold WASM integration & geometry engine
│   ├── examples.ts        # Example CAD operations (hollow box, pipe, etc.)
│   ├── websocket-client.ts # WebSocket client for MCP communication
│   ├── style.css          # Global styles
│   ├── README.md          # Engine API documentation
│   └── vite-env.d.ts      # Vite type definitions
├── mcp-server/            # MCP server for AI control (Claude Desktop)
│   ├── src/
│   │   ├── index.ts       # MCP server main file
│   │   ├── websocket-manager.ts # WebSocket server
│   │   └── types.ts       # Type definitions
│   └── README.md          # MCP server documentation
├── index.html             # HTML entry point
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
└── vite.config.ts         # Vite configuration
```

## Dependencies

- **Vite**: Fast development server and build tool
- **TypeScript**: Type-safe JavaScript
- **Three.js** (v0.171.0): 3D rendering library
- **Manifold-3D** (v3.3.2): Robust manifold mesh geometry library
- **@types/three**: TypeScript definitions for Three.js

## Features

✅ **Manifold WebAssembly Integration** - Fast, robust 3D geometry operations
✅ **Three.js Rendering** - Hardware-accelerated 3D visualization
✅ **TypeScript** - Full type safety and IntelliSense support
✅ **Boolean Operations** - Union, subtract, intersect operations on 3D shapes
✅ **Metadata Extraction** - Volume, bounding box, vertex/triangle counts
✅ **Example Shapes** - Pre-built examples (hollow box, pipe, bracket, etc.)
✅ **MCP Server** - Control CAD from Claude Desktop via AI
✅ **WebSocket Communication** - Real-time control from external applications

## Quick Start

### Browser Application

```bash
# Install dependencies
npm install

# Start development server (http://localhost:3000)
npm run dev
```

Open your browser to http://localhost:3000. You should see a **cube with a sphere subtracted from it**, rotating in 3D with metadata displayed in the top-left corner.

### MCP Server (Optional - for Claude Desktop integration)

```bash
# Install MCP server dependencies
cd mcp-server
npm install

# Run the MCP server
npm run dev
```

The MCP server will start on `ws://localhost:8080` and wait for browser connections. See [mcp-server/README.md](mcp-server/README.md) for configuration with Claude Desktop.

## Engine API (src/engine.ts)

The engine module provides integration between Manifold-3D and Three.js.

### Basic Usage

```typescript
import { createInitialScene } from './engine'
import * as THREE from 'three'

// Create a demo scene (cube - sphere)
const { geometry, metadata } = await createInitialScene()

// Use the geometry in Three.js
const material = new THREE.MeshStandardMaterial({ color: 0x3b82f6 })
const mesh = new THREE.Mesh(geometry, material)
scene.add(mesh)

// Access metadata
console.log('Volume:', metadata.volume)
console.log('Vertices:', metadata.numVertices)
console.log('Triangles:', metadata.numTriangles)
console.log('Bounding Box:', metadata.boundingBox)
```

### Advanced Usage

```typescript
import { initManifold } from './engine'

// Get direct access to Manifold WASM module
const wasm = await initManifold()

// Create custom shapes
const cube = wasm.Manifold.cube([100, 100, 100], true)
const sphere = wasm.Manifold.sphere(60, 100)

// Boolean operations
const result = cube.subtract(sphere)

// Transformations
const translated = result.translate([50, 0, 0])
const rotated = translated.rotate([45, 0, 0])

// Get properties
const volume = rotated.volume()
const bbox = rotated.boundingBox()

// Convert to Three.js (see engine.ts for helper function)
const mesh = rotated.getMesh()

// Always clean up Manifold objects!
cube.delete()
sphere.delete()
result.delete()
rotated.delete()
// Note: mesh from getMesh() is a plain JS object, doesn't need .delete()
```

## Example Shapes (src/examples.ts)

Pre-built CAD operations you can use:

```typescript
import {
  createHollowBox,
  createPipe,
  createBracket,
  createRoundedCube,
  createSphereGrid
} from './examples'

// Create a hollow box
const { geometry, metadata } = await createHollowBox(100, 10)

// Create a pipe
const pipe = await createPipe(100, 20, 15, 64)

// Create a mounting bracket
const bracket = await createBracket()
```

## Manifold Operations Reference

```typescript
// Primitives
wasm.Manifold.cube([x, y, z], centered)
wasm.Manifold.sphere(radius, circularSegments)
wasm.Manifold.cylinder(height, radiusLow, radiusHigh, circularSegments, centerZ)
wasm.Manifold.tetrahedron()

// Boolean operations
shape1.add(shape2)        // Union
shape1.subtract(shape2)   // Difference
shape1.intersect(shape2)  // Intersection

// Transformations
shape.translate([x, y, z])
shape.rotate([x, y, z])     // Euler angles in degrees
shape.scale([x, y, z])
shape.mirror([x, y, z])     // Normal vector

// Queries
shape.volume()              // Volume in cubic units
shape.boundingBox()         // { min: [x,y,z], max: [x,y,z] }
shape.numVert()            // Number of vertices
shape.numTri()             // Number of triangles

// Memory management (important!)
shape.delete()             // Free WASM memory
```

## Development

```bash
# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Type checking
npx tsc --noEmit
```

## Architecture

1. **main.ts** - Sets up Three.js scene, camera, lights, and rendering loop
2. **engine.ts** - Loads Manifold WASM, creates geometries, converts to Three.js format
3. **examples.ts** - Pre-built CAD operations demonstrating various techniques

The application flow:
1. WASM module loads asynchronously
2. Manifold operations create 3D geometry
3. Geometry is converted to Three.js BufferGeometry
4. Three.js renders the scene with proper lighting and materials

## Memory Management

Manifold uses manual memory management. Always call `.delete()` on:
- Manifold objects after use
- Mesh objects returned from `.getMesh()`
- Intermediate results in chains of operations

```typescript
// ❌ Bad - memory leak
const result = cube.subtract(sphere).translate([10, 0, 0])

// ✅ Good - proper cleanup
const diff = cube.subtract(sphere)
const result = diff.translate([10, 0, 0])
diff.delete()  // Clean up intermediate result
```

## MCP Server - AI Control via Claude Desktop

The project includes an MCP (Model Context Protocol) server that allows AI assistants like Claude Desktop to control the CAD application.

### Architecture

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   Claude    │◄──MCP──►│  MCP Server  │◄──WS───►│   Browser   │
│   Desktop   │         │   (Node.js)  │         │  (Vite App) │
└─────────────┘         └──────────────┘         └─────────────┘
```

### Available MCP Tools

**render_shape** - Render 3D shapes with natural language:
- "Create a sphere with radius 50 at position [100, 0, 0]"
- "Add a hollow box with wall thickness 10"
- "Render a pipe with height 150"

**get_scene_info** - Query the current scene:
- "What shapes are in the scene?"
- "How many vertices does the current model have?"

### Setup with Claude Desktop

1. Start the browser app: `npm run dev`
2. Start the MCP server: `cd mcp-server && npm run dev`
3. Configure Claude Desktop (see [mcp-server/README.md](mcp-server/README.md))
4. Use natural language in Claude Desktop to control the CAD application!

**Example conversation:**

> **You:** "Create a blue sphere at the origin"
>
> **Claude:** *Calls render_shape tool* → Sphere appears in browser
>
> **You:** "Now add a cube next to it"
>
> **Claude:** *Calls render_shape with position offset* → Cube appears

See [mcp-server/README.md](mcp-server/README.md) for full documentation.

## WebSocket API

The browser application connects to `ws://localhost:8080` and accepts commands:

```typescript
// Render a shape
{
  "type": "render_shape",
  "data": {
    "type": "sphere",
    "radius": 30,
    "position": [50, 0, 0]
  }
}

// Get scene info
{
  "type": "get_scene_info"
}
```

## Resources

- [Engine API Documentation](src/README.md)
- [MCP Server Documentation](mcp-server/README.md)
- [Three.js Documentation](https://threejs.org/docs/)
- [Manifold-3D Documentation](https://manifoldcad.org/docs/jsapi/)
- [Manifold GitHub](https://github.com/elalish/manifold)
- [Vite Documentation](https://vitejs.dev/)
- [Model Context Protocol](https://modelcontextprotocol.io/)

## License

This project uses:
- Manifold-3D (Apache 2.0)
- Three.js (MIT)
- Vite (MIT)
- MCP SDK (MIT)
