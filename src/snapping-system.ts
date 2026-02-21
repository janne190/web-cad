/**
 * Snapping System for Web CAD
 * Provides intelligent snap-to functionality for precise point placement
 */

import * as THREE from 'three'

export type SnapType = 'endpoint' | 'midpoint' | 'center' | 'intersection' | 'perpendicular' | 'tangent' | 'grid'

export interface SnapResult {
  point: THREE.Vector3
  type: SnapType
  distance: number // Distance from cursor in screen space
  objectId?: string
}

export interface SnapSettings {
  endpoint: boolean
  midpoint: boolean
  center: boolean
  intersection: boolean
  perpendicular: boolean
  tangent: boolean
  grid: boolean
}

export class SnappingSystem {
  private scene: THREE.Scene
  private camera: THREE.Camera
  private snapDistance: number = 15 // pixels - snap threshold
  private snapIndicator: THREE.Mesh | null = null
  private enabled: boolean = true

  // Snap types enabled/disabled
  private snapSettings: SnapSettings = {
    endpoint: true,
    midpoint: true,
    center: true,
    intersection: true,
    perpendicular: true,
    tangent: true,
    grid: false
  }

  // Colors for different snap types
  private snapColors: Record<SnapType, number> = {
    endpoint: 0x00ff00,    // Green
    midpoint: 0x0099ff,    // Blue
    center: 0xffff00,      // Yellow
    intersection: 0xff0000, // Red
    perpendicular: 0x9900ff, // Purple
    tangent: 0x00ffff,     // Cyan
    grid: 0x888888         // Gray
  }

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.scene = scene
    this.camera = camera
    this.createSnapIndicator()
  }

  /**
   * Create visual snap indicator
   */
  private createSnapIndicator() {
    const geometry = new THREE.SphereGeometry(4, 8, 8)
    const material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      depthTest: false,
      transparent: true,
      opacity: 0.8
    })
    this.snapIndicator = new THREE.Mesh(geometry, material)
    this.snapIndicator.visible = false
    this.snapIndicator.renderOrder = 999 // Render on top
    this.scene.add(this.snapIndicator)
  }

  /**
   * Find nearest snap point from cursor position
   */
  findSnapPoint(cursorPoint: THREE.Vector3, domElement: HTMLElement): SnapResult | null {
    if (!this.enabled) return null

    const snapCandidates: SnapResult[] = []

    // Get all objects from scene (excluding helpers, grids, etc.)
    const drawingObjects = this.getDrawingObjects()

    // Check each snap type
    if (this.snapSettings.endpoint) {
      const endpoints = this.findEndpoints(drawingObjects)
      snapCandidates.push(...endpoints)
    }

    if (this.snapSettings.midpoint) {
      const midpoints = this.findMidpoints(drawingObjects)
      snapCandidates.push(...midpoints)
    }

    if (this.snapSettings.center) {
      const centers = this.findCenters(drawingObjects)
      snapCandidates.push(...centers)
    }

    if (this.snapSettings.intersection) {
      const intersections = this.findIntersections(drawingObjects)
      snapCandidates.push(...intersections)
    }

    // Calculate screen-space distance for each candidate
    snapCandidates.forEach(candidate => {
      candidate.distance = this.getScreenDistance(candidate.point, cursorPoint, domElement)
    })

    // Filter by snap distance threshold
    const validSnaps = snapCandidates.filter(snap => snap.distance < this.snapDistance)

    if (validSnaps.length === 0) {
      this.hideSnapIndicator()
      return null
    }

    // Find closest snap point
    validSnaps.sort((a, b) => a.distance - b.distance)
    const bestSnap = validSnaps[0]

    // Show snap indicator
    this.showSnapIndicator(bestSnap.point, bestSnap.type)

    return bestSnap
  }

  /**
   * Find all endpoints in drawing objects
   */
  private findEndpoints(objects: THREE.Object3D[]): SnapResult[] {
    const endpoints: SnapResult[] = []

    objects.forEach(obj => {
      if (obj instanceof THREE.Line || obj instanceof THREE.LineLoop) {
        const positions = obj.geometry.attributes.position
        if (!positions) return

        // First point (start)
        const start = new THREE.Vector3(
          positions.getX(0),
          positions.getY(0),
          positions.getZ(0)
        )
        obj.localToWorld(start)
        endpoints.push({
          point: start,
          type: 'endpoint',
          distance: 0,
          objectId: obj.uuid
        })

        // Last point (end) - only for Line, not LineLoop
        if (obj instanceof THREE.Line && !(obj instanceof THREE.LineLoop)) {
          const count = positions.count
          const end = new THREE.Vector3(
            positions.getX(count - 1),
            positions.getY(count - 1),
            positions.getZ(count - 1)
          )
          obj.localToWorld(end)
          endpoints.push({
            point: end,
            type: 'endpoint',
            distance: 0,
            objectId: obj.uuid
          })
        }
      }

      // Points (mesh spheres)
      if (obj.userData.isConstructionPoint) {
        endpoints.push({
          point: obj.position.clone(),
          type: 'endpoint',
          distance: 0,
          objectId: obj.uuid
        })
      }
    })

    return endpoints
  }

  /**
   * Find all midpoints in drawing objects
   */
  private findMidpoints(objects: THREE.Object3D[]): SnapResult[] {
    const midpoints: SnapResult[] = []

    objects.forEach(obj => {
      if (obj instanceof THREE.Line) {
        const positions = obj.geometry.attributes.position
        if (!positions) return

        // For each line segment, find midpoint
        for (let i = 0; i < positions.count - 1; i++) {
          const p1 = new THREE.Vector3(
            positions.getX(i),
            positions.getY(i),
            positions.getZ(i)
          )
          const p2 = new THREE.Vector3(
            positions.getX(i + 1),
            positions.getY(i + 1),
            positions.getZ(i + 1)
          )

          obj.localToWorld(p1)
          obj.localToWorld(p2)

          const midpoint = new THREE.Vector3().lerpVectors(p1, p2, 0.5)

          midpoints.push({
            point: midpoint,
            type: 'midpoint',
            distance: 0,
            objectId: obj.uuid
          })
        }
      }
    })

    return midpoints
  }

  /**
   * Find centers of circles and arcs
   */
  private findCenters(objects: THREE.Object3D[]): SnapResult[] {
    const centers: SnapResult[] = []

    objects.forEach(obj => {
      // Check if this is a circle or arc based on geometry type
      if (obj instanceof THREE.LineLoop || obj instanceof THREE.Line) {
        // Check if it has circle/arc metadata
        if (obj.userData.isCircle || obj.userData.isArc) {
          const center = obj.userData.center
          if (center) {
            centers.push({
              point: new THREE.Vector3(center.x, center.y, center.z),
              type: 'center',
              distance: 0,
              objectId: obj.uuid
            })
          }
        }
      }
    })

    return centers
  }

  /**
   * Find intersection points between objects
   */
  private findIntersections(objects: THREE.Object3D[]): SnapResult[] {
    const intersections: SnapResult[] = []

    // This is complex - simplified version for line-line intersections
    // Full implementation would handle line-circle, circle-circle, etc.

    for (let i = 0; i < objects.length; i++) {
      for (let j = i + 1; j < objects.length; j++) {
        const obj1 = objects[i]
        const obj2 = objects[j]

        if (obj1 instanceof THREE.Line && obj2 instanceof THREE.Line) {
          const points = this.findLineLineIntersections(obj1, obj2)
          intersections.push(...points.map(point => ({
            point,
            type: 'intersection' as SnapType,
            distance: 0
          })))
        }
      }
    }

    return intersections
  }

  /**
   * Find intersection points between two lines (simplified 2D version)
   */
  private findLineLineIntersections(line1: THREE.Line, line2: THREE.Line): THREE.Vector3[] {
    const intersections: THREE.Vector3[] = []

    const pos1 = line1.geometry.attributes.position
    const pos2 = line2.geometry.attributes.position

    if (!pos1 || !pos2) return intersections

    // Check each segment of line1 against each segment of line2
    for (let i = 0; i < pos1.count - 1; i++) {
      const l1p1 = new THREE.Vector3(pos1.getX(i), pos1.getY(i), pos1.getZ(i))
      const l1p2 = new THREE.Vector3(pos1.getX(i + 1), pos1.getY(i + 1), pos1.getZ(i + 1))
      line1.localToWorld(l1p1)
      line1.localToWorld(l1p2)

      for (let j = 0; j < pos2.count - 1; j++) {
        const l2p1 = new THREE.Vector3(pos2.getX(j), pos2.getY(j), pos2.getZ(j))
        const l2p2 = new THREE.Vector3(pos2.getX(j + 1), pos2.getY(j + 1), pos2.getZ(j + 1))
        line2.localToWorld(l2p1)
        line2.localToWorld(l2p2)

        const intersection = this.lineSegmentIntersection(l1p1, l1p2, l2p1, l2p2)
        if (intersection) {
          intersections.push(intersection)
        }
      }
    }

    return intersections
  }

  /**
   * Calculate intersection point of two line segments (2D/3D)
   */
  private lineSegmentIntersection(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    p4: THREE.Vector3
  ): THREE.Vector3 | null {
    // Simplified 2D intersection (assumes coplanar segments)
    const x1 = p1.x, y1 = p1.y
    const x2 = p2.x, y2 = p2.y
    const x3 = p3.x, y3 = p3.y
    const x4 = p4.x, y4 = p4.y

    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)

    if (Math.abs(denom) < 0.0001) return null // Parallel

    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom

    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return new THREE.Vector3(
        x1 + t * (x2 - x1),
        y1 + t * (y2 - y1),
        p1.z // Use Z from first line
      )
    }

    return null
  }

  /**
   * Get screen-space distance between two 3D points
   */
  private getScreenDistance(
    point1: THREE.Vector3,
    point2: THREE.Vector3,
    domElement: HTMLElement
  ): number {
    const p1Screen = this.worldToScreen(point1, domElement)
    const p2Screen = this.worldToScreen(point2, domElement)

    const dx = p1Screen.x - p2Screen.x
    const dy = p1Screen.y - p2Screen.y

    return Math.sqrt(dx * dx + dy * dy)
  }

  /**
   * Convert world coordinates to screen coordinates
   */
  private worldToScreen(point: THREE.Vector3, domElement: HTMLElement): THREE.Vector2 {
    const vector = point.clone()
    vector.project(this.camera)

    const rect = domElement.getBoundingClientRect()
    const x = (vector.x + 1) * rect.width / 2
    const y = (-vector.y + 1) * rect.height / 2

    return new THREE.Vector2(x, y)
  }

  /**
   * Get all drawing objects from scene (exclude helpers, grids, etc.)
   */
  private getDrawingObjects(): THREE.Object3D[] {
    const objects: THREE.Object3D[] = []

    this.scene.traverse(obj => {
      // Include lines, meshes that represent drawing geometry
      if (obj instanceof THREE.Line || obj instanceof THREE.LineLoop) {
        // Exclude grid helpers and axes
        if (obj.name && (obj.name.includes('grid') || obj.name.includes('axes'))) {
          return
        }
        // Exclude plane mesh used for raycasting
        if (obj.material && (obj.material as any).opacity === 0) {
          return
        }
        objects.push(obj)
      }

      // Include construction points
      if (obj.userData && obj.userData.isConstructionPoint) {
        objects.push(obj)
      }
    })

    return objects
  }

  /**
   * Show snap indicator at point with color based on snap type
   */
  showSnapIndicator(point: THREE.Vector3, type: SnapType) {
    if (!this.snapIndicator) return

    this.snapIndicator.position.copy(point)
    this.snapIndicator.visible = true

    // Update color based on snap type
    const color = this.snapColors[type]
    ;(this.snapIndicator.material as THREE.MeshBasicMaterial).color.setHex(color)
  }

  /**
   * Hide snap indicator
   */
  hideSnapIndicator() {
    if (this.snapIndicator) {
      this.snapIndicator.visible = false
    }
  }

  /**
   * Enable/disable snapping
   */
  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) {
      this.hideSnapIndicator()
    }
  }

  /**
   * Check if snapping is enabled
   */
  isEnabled(): boolean {
    return this.enabled
  }

  /**
   * Update snap settings
   */
  setSnapSetting(type: keyof SnapSettings, enabled: boolean) {
    this.snapSettings[type] = enabled
  }

  /**
   * Get snap settings
   */
  getSnapSettings(): SnapSettings {
    return { ...this.snapSettings }
  }

  /**
   * Set snap distance threshold in pixels
   */
  setSnapDistance(distance: number) {
    this.snapDistance = distance
  }

  /**
   * Get snap distance threshold
   */
  getSnapDistance(): number {
    return this.snapDistance
  }

  /**
   * Clean up resources
   */
  dispose() {
    if (this.snapIndicator) {
      this.scene.remove(this.snapIndicator)
      this.snapIndicator.geometry.dispose()
      ;(this.snapIndicator.material as THREE.Material).dispose()
      this.snapIndicator = null
    }
  }
}
