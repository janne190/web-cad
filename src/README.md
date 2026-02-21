# Web CAD Engine

## engine.ts - Manifold WebAssembly Integration

The `engine.ts` module provides integration between Manifold-3D geometry operations and Three.js rendering.

### API Overview

#### `initManifold(): Promise<ManifoldToplevel>`
Initializes the Manifold WebAssembly module. Called automatically by other functions.

```typescript
import { initManifold } from './engine'

const wasm = await initManifold()
```

#### `createInitialScene(): Promise<SceneResult>`
Creates a demo scene with a cube-sphere boolean difference operation.

**Returns:**
```typescript
{
  geometry: THREE.BufferGeometry,  // Ready to use with THREE.Mesh
  metadata: {
    volume: number,                 // Volume in cubic units
    boundingBox: {
      min: [x, y, z],
      max: [x, y, z]
    },
    numVertices: number,
    numTriangles: number
  }
}
```

**Example:**
```typescript
import { createInitialScene } from './engine'
import * as THREE from 'three'

const { geometry, metadata } = await createInitialScene()
const material = new THREE.MeshStandardMaterial({ color: 0x3b82f6 })
const mesh = new THREE.Mesh(geometry, material)
scene.add(mesh)

console.log('Volume:', metadata.volume)
console.log('Vertices:', metadata.numVertices)
```

#### `createCustomShape(operation, shapes): Promise<SceneResult>`
Perform boolean operations on multiple Manifold shapes.

**Parameters:**
- `operation`: `'union' | 'subtract' | 'intersect'`
- `shapes`: Array of Manifold objects

**Example:**
```typescript
import { initManifold, createCustomShape } from './engine'

const wasm = await initManifold()

const cube1 = wasm.Manifold.cube([50, 50, 50], true)
const cube2 = wasm.Manifold.cube([50, 50, 50], true)
  .translate([25, 25, 25])

const result = await createCustomShape('union', [cube1, cube2])
```

#### `getManifold(): ManifoldToplevel | null`
Get the initialized Manifold module for custom operations.

**Example:**
```typescript
import { getManifold } from './engine'

const wasm = getManifold()
if (wasm) {
  const sphere = wasm.Manifold.sphere(10, 64)
  const cylinder = wasm.Manifold.cylinder(20, 5, 5, 32)
  const result = sphere.add(cylinder)
}
```

### Available Manifold Operations

Once you have the Manifold module, you can create shapes:

```typescript
const wasm = await initManifold()

// Primitives
const cube = wasm.Manifold.cube([x, y, z], centered)
const sphere = wasm.Manifold.sphere(radius, segments)
const cylinder = wasm.Manifold.cylinder(height, radiusLow, radiusHigh, segments, centerZ)
const tetrahedron = wasm.Manifold.tetrahedron()

// Boolean operations
const union = shape1.add(shape2)
const difference = shape1.subtract(shape2)
const intersection = shape1.intersect(shape2)

// Transformations
const translated = shape.translate([x, y, z])
const rotated = shape.rotate([x, y, z])  // Euler angles in degrees
const scaled = shape.scale([x, y, z])
const mirrored = shape.mirror([x, y, z])  // Normal vector

// Queries
const volume = shape.volume()
const bbox = shape.boundingBox()  // { min: [x,y,z], max: [x,y,z] }
const numVert = shape.numVert()
const numTri = shape.numTri()

// Mesh export
const mesh = shape.getMesh()
// mesh.vertProperties - Float32Array of vertex data
// mesh.triVerts - Uint32Array of triangle indices
// mesh.numProp - number of properties per vertex

// Cleanup (important!)
shape.delete()
// Note: mesh from getMesh() is a plain JS object, doesn't need .delete()
```

### Memory Management

Manifold uses manual memory management. Always call `.delete()` on objects when done:

```typescript
const cube = wasm.Manifold.cube([10, 10, 10])
const sphere = wasm.Manifold.sphere(5)
const result = cube.subtract(sphere)

// Use the result...
const geometry = manifoldToThreeGeometry(result)

// Clean up
cube.delete()
sphere.delete()
result.delete()
```

### Example: Custom CAD Operation

```typescript
import { initManifold } from './engine'
import * as THREE from 'three'

async function createBracket() {
  const wasm = await initManifold()

  // Base plate
  const base = wasm.Manifold.cube([100, 50, 5], false)

  // Mounting holes
  const hole = wasm.Manifold.cylinder(5, 4, 4, 32)
  const hole1 = hole.translate([10, 25, 0])
  const hole2 = hole.translate([90, 25, 0])

  // Support arm
  const arm = wasm.Manifold.cube([10, 50, 40], false)
    .translate([45, 0, 5])

  // Combine everything
  let result = base.add(arm)
  result = result.subtract(hole1)
  result = result.subtract(hole2)

  // Get metadata
  const volume = result.volume()
  const bbox = result.boundingBox()

  // Convert to Three.js
  const mesh = result.getMesh()
  const positions = new Float32Array(mesh.numVert * 3)
  for (let i = 0; i < mesh.numVert; i++) {
    positions[i * 3] = mesh.vertProperties[i * mesh.numProp]
    positions[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1]
    positions[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2]
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))
  geometry.computeVertexNormals()

  // Cleanup
  base.delete()
  hole.delete()
  hole1.delete()
  hole2.delete()
  arm.delete()
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return { geometry, volume, bbox }
}
```

## Resources

- [Manifold Documentation](https://manifoldcad.org/docs/jsapi/)
- [Three.js Documentation](https://threejs.org/docs/)
- [Manifold Examples](https://github.com/elalish/manifold/tree/master/bindings/wasm/examples)
