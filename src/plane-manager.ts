/**
 * Plane Manager for Web CAD
 * Manages construction planes for 2D sketching at any position/angle
 */

import * as THREE from 'three'

export type PlaneCreationType = 'threePoint' | 'offset' | 'pointNormal' | 'standard'

export interface ConstructionPlane {
  id: string
  name: string
  type: PlaneCreationType
  mesh: THREE.Mesh // Visual grid representation
  plane: THREE.Plane // Math plane for raycasting
  normal: THREE.Vector3
  point: THREE.Vector3 // Point on plane
  visible: boolean
  active: boolean
  color: number
}

export class PlaneManager {
  private scene: THREE.Scene
  private planes: Map<string, ConstructionPlane> = new Map()
  private activePlaneId: string | null = null
  private planeCounter: number = 0

  // Default colors for construction planes
  private planeColors = [
    0x00ffff, // Cyan
    0xff00ff, // Magenta
    0xffff00, // Yellow
    0x00ff00, // Green
    0xff6600, // Orange
    0x9900ff  // Purple
  ]
  private colorIndex = 0

  // Callbacks
  public onPlaneCreated?: (plane: ConstructionPlane) => void
  public onPlaneActivated?: (plane: ConstructionPlane | null) => void
  public onPlaneDeleted?: (planeId: string) => void

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  /**
   * Create plane from three points
   */
  createPlaneFromThreePoints(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    name?: string
  ): ConstructionPlane {
    // Calculate plane normal using cross product
    const v1 = new THREE.Vector3().subVectors(p2, p1)
    const v2 = new THREE.Vector3().subVectors(p3, p1)
    const normal = new THREE.Vector3().crossVectors(v1, v2).normalize()

    // Create plane
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, p1)

    return this.createPlane(
      p1,
      normal,
      name || `Plane from 3 points ${this.planeCounter}`,
      'threePoint'
    )
  }

  /**
   * Create offset plane (parallel to existing plane at distance)
   */
  createOffsetPlane(
    basePlane: ConstructionPlane,
    distance: number,
    name?: string
  ): ConstructionPlane {
    // Calculate new point on plane
    const offsetPoint = basePlane.point.clone().add(
      basePlane.normal.clone().multiplyScalar(distance)
    )

    return this.createPlane(
      offsetPoint,
      basePlane.normal.clone(),
      name || `Offset ${basePlane.name} (${distance.toFixed(1)})`,
      'offset'
    )
  }

  /**
   * Create plane from point and normal vector
   */
  createPlaneFromPointNormal(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    name?: string
  ): ConstructionPlane {
    return this.createPlane(
      point,
      normal.clone().normalize(),
      name || `Plane ${this.planeCounter}`,
      'pointNormal'
    )
  }

  /**
   * Create standard plane (XY, XZ, or YZ)
   */
  createStandardPlane(
    type: 'XY' | 'XZ' | 'YZ',
    offset: number = 0
  ): ConstructionPlane {
    let point: THREE.Vector3
    let normal: THREE.Vector3
    let name: string

    switch (type) {
      case 'XY':
        point = new THREE.Vector3(0, 0, offset)
        normal = new THREE.Vector3(0, 0, 1)
        name = offset === 0 ? 'XY Plane' : `XY Plane (Z=${offset})`
        break
      case 'XZ':
        point = new THREE.Vector3(0, offset, 0)
        normal = new THREE.Vector3(0, 1, 0)
        name = offset === 0 ? 'XZ Plane' : `XZ Plane (Y=${offset})`
        break
      case 'YZ':
        point = new THREE.Vector3(offset, 0, 0)
        normal = new THREE.Vector3(1, 0, 0)
        name = offset === 0 ? 'YZ Plane' : `YZ Plane (X=${offset})`
        break
    }

    return this.createPlane(point, normal, name, 'standard')
  }

  /**
   * Internal method to create a plane
   */
  private createPlane(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    name: string,
    type: PlaneCreationType
  ): ConstructionPlane {
    this.planeCounter++
    const id = `plane-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`

    // Create THREE.Plane for raycasting
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point)

    // Get color for this plane
    const color = this.planeColors[this.colorIndex % this.planeColors.length]
    this.colorIndex++

    // Create visual grid mesh
    const mesh = this.createPlaneGrid(point, normal, color)

    const constructionPlane: ConstructionPlane = {
      id,
      name,
      type,
      mesh,
      plane,
      normal: normal.clone(),
      point: point.clone(),
      visible: true,
      active: false,
      color
    }

    // Add to scene and storage
    this.scene.add(mesh)
    this.planes.set(id, constructionPlane)

    // Call callback
    if (this.onPlaneCreated) {
      this.onPlaneCreated(constructionPlane)
    }

    console.log(`📐 Created plane: ${name}`, constructionPlane)
    return constructionPlane
  }

  /**
   * Create visual grid mesh for a plane
   */
  private createPlaneGrid(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    color: number
  ): THREE.Mesh {
    const size = 400
    const divisions = 20

    // Create grid geometry
    const gridHelper = new THREE.GridHelper(size, divisions, color, color)

    // Convert grid helper to mesh for easier manipulation
    const geometry = new THREE.PlaneGeometry(size, size, divisions, divisions)
    const material = new THREE.MeshBasicMaterial({
      color: color,
      wireframe: true,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide
    })

    const mesh = new THREE.Mesh(geometry, material)

    // Position mesh at point
    mesh.position.copy(point)

    // Orient mesh according to normal
    // Default plane is XY (normal pointing up in Z)
    const defaultNormal = new THREE.Vector3(0, 0, 1)
    const quaternion = new THREE.Quaternion().setFromUnitVectors(defaultNormal, normal)
    mesh.setRotationFromQuaternion(quaternion)

    // Add edge lines for better visibility
    const edges = new THREE.EdgesGeometry(geometry)
    const lineMaterial = new THREE.LineBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.5
    })
    const lineSegments = new THREE.LineSegments(edges, lineMaterial)
    mesh.add(lineSegments)

    // Mark as construction plane
    mesh.userData.isConstructionPlane = true
    mesh.userData.planeId = null // Will be set when added to plane

    return mesh
  }

  /**
   * Set active plane for drawing
   */
  setActivePlane(planeId: string | null) {
    // Deactivate current active plane
    if (this.activePlaneId) {
      const currentPlane = this.planes.get(this.activePlaneId)
      if (currentPlane) {
        currentPlane.active = false
        this.updatePlaneVisual(currentPlane, false)
      }
    }

    // Activate new plane
    this.activePlaneId = planeId

    if (planeId) {
      const newPlane = this.planes.get(planeId)
      if (newPlane) {
        newPlane.active = true
        this.updatePlaneVisual(newPlane, true)

        if (this.onPlaneActivated) {
          this.onPlaneActivated(newPlane)
        }

        console.log(`✅ Activated plane: ${newPlane.name}`)
      }
    } else {
      if (this.onPlaneActivated) {
        this.onPlaneActivated(null)
      }
      console.log('❌ No active plane')
    }
  }

  /**
   * Update plane visual appearance based on active state
   */
  private updatePlaneVisual(plane: ConstructionPlane, active: boolean) {
    const material = plane.mesh.material as THREE.MeshBasicMaterial

    if (active) {
      // Highlight active plane
      material.opacity = 0.5
      material.color.setHex(plane.color)
      // Make edges brighter
      const lineSegments = plane.mesh.children.find(child => child instanceof THREE.LineSegments)
      if (lineSegments) {
        (lineSegments as THREE.LineSegments).material = new THREE.LineBasicMaterial({
          color: plane.color,
          transparent: true,
          opacity: 0.8,
          linewidth: 2
        })
      }
    } else {
      // Dim inactive plane
      material.opacity = 0.3
      const lineSegments = plane.mesh.children.find(child => child instanceof THREE.LineSegments)
      if (lineSegments) {
        (lineSegments as THREE.LineSegments).material = new THREE.LineBasicMaterial({
          color: plane.color,
          transparent: true,
          opacity: 0.5
        })
      }
    }
  }

  /**
   * Get active plane
   */
  getActivePlane(): ConstructionPlane | null {
    if (!this.activePlaneId) return null
    return this.planes.get(this.activePlaneId) || null
  }

  /**
   * Get plane by ID
   */
  getPlane(planeId: string): ConstructionPlane | null {
    return this.planes.get(planeId) || null
  }

  /**
   * Get all planes
   */
  getAllPlanes(): ConstructionPlane[] {
    return Array.from(this.planes.values())
  }

  /**
   * Set plane visibility
   */
  setPlaneVisibility(planeId: string, visible: boolean) {
    const plane = this.planes.get(planeId)
    if (plane) {
      plane.visible = visible
      plane.mesh.visible = visible
      console.log(`👁️ Plane ${plane.name} visibility: ${visible}`)
    }
  }

  /**
   * Delete plane
   */
  deletePlane(planeId: string) {
    const plane = this.planes.get(planeId)
    if (!plane) return

    // If this is the active plane, deactivate it
    if (this.activePlaneId === planeId) {
      this.setActivePlane(null)
    }

    // Remove from scene
    this.scene.remove(plane.mesh)

    // Dispose geometry and material
    plane.mesh.geometry.dispose()
    ;(plane.mesh.material as THREE.Material).dispose()

    // Dispose edge lines
    plane.mesh.children.forEach(child => {
      if (child instanceof THREE.LineSegments) {
        child.geometry.dispose()
        ;(child.material as THREE.Material).dispose()
      }
    })

    // Remove from storage
    this.planes.delete(planeId)

    // Call callback
    if (this.onPlaneDeleted) {
      this.onPlaneDeleted(planeId)
    }

    console.log(`🗑️ Deleted plane: ${plane.name}`)
  }

  /**
   * Rename plane
   */
  renamePlane(planeId: string, newName: string) {
    const plane = this.planes.get(planeId)
    if (plane) {
      plane.name = newName
      console.log(`✏️ Renamed plane to: ${newName}`)
    }
  }

  /**
   * Raycast against active plane (or specific plane)
   */
  raycastPlane(
    ray: THREE.Ray,
    planeId?: string
  ): THREE.Vector3 | null {
    const plane = planeId ? this.planes.get(planeId) : this.getActivePlane()
    if (!plane) return null

    const target = new THREE.Vector3()
    const intersection = ray.intersectPlane(plane.plane, target)

    return intersection
  }

  /**
   * Project point onto active plane
   */
  projectPointOntoPlane(
    point: THREE.Vector3,
    planeId?: string
  ): THREE.Vector3 {
    const plane = planeId ? this.planes.get(planeId) : this.getActivePlane()
    if (!plane) return point.clone()

    return plane.plane.projectPoint(point, new THREE.Vector3())
  }

  /**
   * Get distance from point to plane
   */
  getDistanceToPlane(
    point: THREE.Vector3,
    planeId?: string
  ): number {
    const plane = planeId ? this.planes.get(planeId) : this.getActivePlane()
    if (!plane) return 0

    return plane.plane.distanceToPoint(point)
  }

  /**
   * Clean up all planes
   */
  dispose() {
    this.planes.forEach((plane) => {
      this.scene.remove(plane.mesh)
      plane.mesh.geometry.dispose()
      ;(plane.mesh.material as THREE.Material).dispose()

      plane.mesh.children.forEach(child => {
        if (child instanceof THREE.LineSegments) {
          child.geometry.dispose()
          ;(child.material as THREE.Material).dispose()
        }
      })
    })

    this.planes.clear()
    this.activePlaneId = null
  }
}
