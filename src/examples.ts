/**
 * Example CAD operations using Manifold
 * These functions demonstrate various boolean operations and transformations
 */

import { initManifold, SceneResult } from './engine'
import * as THREE from 'three'

/**
 * Create a hollow box (cube with smaller cube subtracted from center)
 */
export async function createHollowBox(
  size: number = 100,
  wallThickness: number = 10
): Promise<SceneResult> {
  const wasm = await initManifold()

  const outer = wasm.Manifold.cube([size, size, size], true)
  const inner = wasm.Manifold.cube(
    [size - wallThickness * 2, size - wallThickness * 2, size - wallThickness * 2],
    true
  )

  const result = outer.subtract(inner)

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

  // Convert to Three.js geometry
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
  outer.delete()
  inner.delete()
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return {
    geometry,
    metadata: {
      volume,
      boundingBox: { min: bbox.min, max: bbox.max },
      numVertices: numVert,
      numTriangles: numTri
    }
  }
}

/**
 * Create a pipe (cylinder with hole through the center)
 */
export async function createPipe(
  height: number = 100,
  outerRadius: number = 20,
  innerRadius: number = 15,
  segments: number = 64
): Promise<SceneResult> {
  const wasm = await initManifold()

  const outer = wasm.Manifold.cylinder(height, outerRadius, outerRadius, segments)
  const inner = wasm.Manifold.cylinder(height + 2, innerRadius, innerRadius, segments)

  const result = outer.subtract(inner)

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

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

  outer.delete()
  inner.delete()
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return {
    geometry,
    metadata: {
      volume,
      boundingBox: { min: bbox.min, max: bbox.max },
      numVertices: numVert,
      numTriangles: numTri
    }
  }
}

/**
 * Create a rounded cube using sphere-cube intersection
 */
export async function createRoundedCube(
  size: number = 100,
  cornerRadius: number = 20
): Promise<SceneResult> {
  const wasm = await initManifold()

  const cube = wasm.Manifold.cube([size, size, size], true)

  // Create a scaled sphere for rounding
  const sphereScale = size / 2 + cornerRadius
  const sphere = wasm.Manifold.sphere(sphereScale, 64)

  const result = cube.intersect(sphere)

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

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

  cube.delete()
  sphere.delete()
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return {
    geometry,
    metadata: {
      volume,
      boundingBox: { min: bbox.min, max: bbox.max },
      numVertices: numVert,
      numTriangles: numTri
    }
  }
}

/**
 * Create multiple spheres in a grid pattern using union
 */
export async function createSphereGrid(
  gridSize: number = 3,
  sphereRadius: number = 15,
  spacing: number = 50
): Promise<SceneResult> {
  const wasm = await initManifold()

  const spheres = []
  const offset = ((gridSize - 1) * spacing) / 2

  for (let x = 0; x < gridSize; x++) {
    for (let y = 0; y < gridSize; y++) {
      for (let z = 0; z < gridSize; z++) {
        const sphere = wasm.Manifold.sphere(sphereRadius, 32)
          .translate([
            x * spacing - offset,
            y * spacing - offset,
            z * spacing - offset
          ])
        spheres.push(sphere)
      }
    }
  }

  // Union all spheres together
  let result = spheres[0]
  for (let i = 1; i < spheres.length; i++) {
    result = result.add(spheres[i])
  }

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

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
  spheres.forEach(s => s.delete())
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return {
    geometry,
    metadata: {
      volume,
      boundingBox: { min: bbox.min, max: bbox.max },
      numVertices: numVert,
      numTriangles: numTri
    }
  }
}

/**
 * Create a simple bracket with mounting holes
 */
export async function createBracket(): Promise<SceneResult> {
  const wasm = await initManifold()

  // Base plate
  const base = wasm.Manifold.cube([100, 50, 5], false)

  // Vertical support
  const support = wasm.Manifold.cube([10, 50, 40], false)
    .translate([45, 0, 5])

  // Mounting holes
  const holeRadius = 4
  const hole = wasm.Manifold.cylinder(6, holeRadius, holeRadius, 32)
  const hole1 = hole.translate([10, 25, -0.5])
  const hole2 = hole.translate([90, 25, -0.5])

  // Combine parts
  let result = base.add(support)
  result = result.subtract(hole1)
  result = result.subtract(hole2)

  const volume = result.volume()
  const bbox = result.boundingBox()
  const numVert = result.numVert()
  const numTri = result.numTri()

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
  support.delete()
  hole.delete()
  hole1.delete()
  hole2.delete()
  result.delete()
  // mesh is a plain JS object, doesn't need .delete()

  return {
    geometry,
    metadata: {
      volume,
      boundingBox: { min: bbox.min, max: bbox.max },
      numVertices: numVert,
      numTriangles: numTri
    }
  }
}
