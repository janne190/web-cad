import Module, { type ManifoldToplevel } from 'manifold-3d'
import * as THREE from 'three'

export interface SceneMetadata {
  volume: number
  boundingBox: {
    min: [number, number, number]
    max: [number, number, number]
  }
  numVertices: number
  numTriangles: number
}

export interface SceneResult {
  geometry: THREE.BufferGeometry
  metadata: SceneMetadata
}

let manifoldModule: ManifoldToplevel | null = null

/**
 * Initialize the Manifold WebAssembly module
 * This should be called once before using any Manifold operations
 */
export async function initManifold(): Promise<ManifoldToplevel> {
  if (!manifoldModule) {
    console.log('Loading Manifold WASM module...')
    manifoldModule = await Module()
    manifoldModule.setup()
    console.log('Manifold WASM module loaded successfully')
  }
  return manifoldModule
}

/**
 * Convert a Manifold mesh to Three.js BufferGeometry
 */
function manifoldToThreeGeometry(manifold: any): THREE.BufferGeometry {
  const mesh = manifold.getMesh()

  // Extract vertices and indices from the Manifold mesh
  const numVert = mesh.numVert
  const numTri = mesh.triVerts.length / 3

  // vertProperties is a flat array: [x, y, z, ...other props, x, y, z, ...other props, ...]
  // We need to extract just the positions (first 3 values per vertex)
  const positions = new Float32Array(numVert * 3)
  const numProp = mesh.numProp

  for (let i = 0; i < numVert; i++) {
    positions[i * 3] = mesh.vertProperties[i * numProp]      // x
    positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1]  // y
    positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2]  // z
  }

  // Create Three.js geometry
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))

  // Compute normals for proper lighting
  geometry.computeVertexNormals()

  // Note: mesh from getMesh() is a plain JS object, not a WASM object
  // so it doesn't need manual cleanup with .delete()

  return geometry
}

/**
 * Create initial scene with a cube-sphere boolean difference
 * Returns both the Three.js geometry and metadata about the shape
 */
export async function createInitialScene(): Promise<SceneResult> {
  const wasm = await initManifold()

  // Create a cube (100x100x100, centered)
  const cube = wasm.Manifold.cube([100, 100, 100], true)

  // Create a sphere (radius 60, 100 segments for smooth surface)
  const sphere = wasm.Manifold.sphere(60, 100)

  // Perform boolean difference (subtract sphere from cube)
  const result = cube.subtract(sphere)

  // Extract metadata
  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

  // Convert to Three.js geometry
  const geometry = manifoldToThreeGeometry(result)

  // Clean up Manifold objects
  cube.delete()
  sphere.delete()
  result.delete()

  const metadata: SceneMetadata = {
    volume,
    boundingBox: {
      min: bbox.min,
      max: bbox.max
    },
    numVertices: numVert,
    numTriangles: numTri
  }

  console.log('Scene created:', metadata)

  return { geometry, metadata }
}

/**
 * Create a custom shape using Manifold operations
 * Example: union of multiple cubes
 */
export async function createCustomShape(
  operation: 'union' | 'subtract' | 'intersect',
  shapes: any[]
): Promise<SceneResult> {
  const wasm = await initManifold()

  if (shapes.length < 2) {
    throw new Error('Need at least 2 shapes for boolean operation')
  }

  let result = shapes[0]

  for (let i = 1; i < shapes.length; i++) {
    switch (operation) {
      case 'union':
        result = result.add(shapes[i])
        break
      case 'subtract':
        result = result.subtract(shapes[i])
        break
      case 'intersect':
        result = result.intersect(shapes[i])
        break
    }
  }

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

  const geometry = manifoldToThreeGeometry(result)

  result.delete()

  const metadata: SceneMetadata = {
    volume,
    boundingBox: {
      min: bbox.min,
      max: bbox.max
    },
    numVertices: numVert,
    numTriangles: numTri
  }

  return { geometry, metadata }
}

/**
 * Get the initialized Manifold module
 * Useful for creating custom shapes
 */
export function getManifold(): ManifoldToplevel | null {
  return manifoldModule
}
