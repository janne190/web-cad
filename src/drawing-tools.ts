/**
 * Drawing Tools Module for Web CAD
 * Provides interactive drawing tools (Line, Polyline, Circle, Rectangle) with 2D and 3D modes
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { SnappingSystem } from './snapping-system'
import { CoordinateInputDialog } from './coordinate-dialog'
import { PlaneManager } from './plane-manager'

export type DrawingToolType = 'line' | 'polyline' | 'circle' | 'rectangle' | 'point' | 'arc' | null
export type DrawingMode = '2D' | '3D'
export type ActivePlane = 'XY' | 'XZ' | 'YZ'
export type ArcCreationMode = 'centerStartEnd' | 'threePoint' | 'startEndRadius' | 'tangent'

export interface DrawingShape {
  type: DrawingToolType
  geometry: THREE.Line | THREE.LineLoop | THREE.Mesh
  points: THREE.Vector3[]
  plane: ActivePlane
  mode: DrawingMode
}

export class DrawingToolManager {
  private scene: THREE.Scene
  private camera: THREE.Camera
  private domElement: HTMLElement
  private raycaster: THREE.Raycaster
  private orbitControls: OrbitControls

  // Snapping and coordinate input
  private snappingSystem: SnappingSystem
  private coordinateDialog: CoordinateInputDialog
  private planeManager: PlaneManager

  // State
  private activeTool: DrawingToolType = null
  private drawingMode: DrawingMode = '2D'
  private activePlane: ActivePlane = 'XY'
  private arcMode: ArcCreationMode = 'centerStartEnd'
  private isDrawing: boolean = false
  private points: THREE.Vector3[] = []
  private currentCursorPoint: THREE.Vector3 | null = null
  private shiftKeyPressed: boolean = false

  // Visual feedback
  private previewGeometry: THREE.Line | THREE.LineLoop | null = null
  private pointHelpers: THREE.Mesh[] = []
  private cursorHelper: THREE.Mesh | null = null
  private planeMesh: THREE.Mesh | null = null

  // Callbacks
  public onShapeComplete?: (shape: DrawingShape) => void
  public onToolChange?: (tool: DrawingToolType) => void
  public onModeChange?: (mode: DrawingMode) => void

  // Event handlers (stored for cleanup)
  private mouseMoveHandler: (event: MouseEvent) => void
  private mouseClickHandler: (event: MouseEvent) => void
  private keyDownHandler: (event: KeyboardEvent) => void
  private keyUpHandler: (event: KeyboardEvent) => void

  constructor(
    scene: THREE.Scene,
    camera: THREE.Camera,
    domElement: HTMLElement,
    orbitControls: OrbitControls
  ) {
    this.scene = scene
    this.camera = camera
    this.domElement = domElement
    this.orbitControls = orbitControls
    this.raycaster = new THREE.Raycaster()

    // Initialize snapping system, coordinate dialog, and plane manager
    this.snappingSystem = new SnappingSystem(scene, camera)
    this.coordinateDialog = new CoordinateInputDialog()
    this.planeManager = new PlaneManager(scene)

    // Bind event handlers
    this.mouseMoveHandler = this.handleMouseMove.bind(this)
    this.mouseClickHandler = this.handleMouseClick.bind(this)
    this.keyDownHandler = this.handleKeyDown.bind(this)
    this.keyUpHandler = this.handleKeyUp.bind(this)

    // Initialize with XY plane
    this.createPlaneForRaycasting()
  }

  /**
   * Set the active drawing tool
   */
  setTool(tool: DrawingToolType) {
    // If switching tools while drawing, cancel current drawing
    if (this.isDrawing && tool !== this.activeTool) {
      this.cancelDrawing()
    }

    this.activeTool = tool

    if (tool !== null) {
      // Enable drawing mode
      this.enableDrawingMode()
    } else {
      // Disable drawing mode
      this.disableDrawingMode()
    }

    if (this.onToolChange) {
      this.onToolChange(tool)
    }
  }

  /**
   * Set the drawing mode (2D or 3D)
   */
  setMode(mode: DrawingMode) {
    if (this.isDrawing) {
      this.cancelDrawing()
    }

    this.drawingMode = mode

    // Update plane visibility
    if (mode === '2D') {
      this.createPlaneForRaycasting()
    } else {
      if (this.planeMesh) {
        this.scene.remove(this.planeMesh)
        this.planeMesh.geometry.dispose()
        ;(this.planeMesh.material as THREE.Material).dispose()
        this.planeMesh = null
      }
    }

    if (this.onModeChange) {
      this.onModeChange(mode)
    }
  }

  /**
   * Set the active plane for 2D drawing
   */
  setPlane(plane: ActivePlane) {
    if (this.isDrawing) {
      this.cancelDrawing()
    }

    this.activePlane = plane

    // Deactivate any construction plane when switching to standard plane
    this.planeManager.setActivePlane(null)

    // Recreate the raycasting plane
    if (this.drawingMode === '2D') {
      this.createPlaneForRaycasting()
    }
  }

  /**
   * Create invisible plane mesh for raycasting in 2D mode
   */
  private createPlaneForRaycasting() {
    // Remove existing plane
    if (this.planeMesh) {
      this.scene.remove(this.planeMesh)
      this.planeMesh.geometry.dispose()
      ;(this.planeMesh.material as THREE.Material).dispose()
    }

    // Create large plane for raycasting
    const planeSize = 2000
    const geometry = new THREE.PlaneGeometry(planeSize, planeSize)
    const material = new THREE.MeshBasicMaterial({
      color: 0x888888,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    })

    this.planeMesh = new THREE.Mesh(geometry, material)

    // Position and rotate based on active plane
    switch (this.activePlane) {
      case 'XY':
        // XY plane (top view) - normal pointing up (Z axis)
        this.planeMesh.position.set(0, 0, 0)
        this.planeMesh.rotation.set(0, 0, 0)
        break
      case 'XZ':
        // XZ plane (front view) - normal pointing forward (Y axis)
        this.planeMesh.position.set(0, 0, 0)
        this.planeMesh.rotation.set(Math.PI / 2, 0, 0)
        break
      case 'YZ':
        // YZ plane (side view) - normal pointing right (X axis)
        this.planeMesh.position.set(0, 0, 0)
        this.planeMesh.rotation.set(0, Math.PI / 2, 0)
        break
    }

    this.scene.add(this.planeMesh)
  }

  /**
   * Enable drawing mode
   */
  private enableDrawingMode() {
    // Add event listeners
    this.domElement.addEventListener('mousemove', this.mouseMoveHandler)
    this.domElement.addEventListener('click', this.mouseClickHandler)
    window.addEventListener('keydown', this.keyDownHandler)
    window.addEventListener('keyup', this.keyUpHandler)

    // Disable orbit controls to prevent conflicts
    this.orbitControls.enabled = false

    // Create cursor helper
    this.createCursorHelper()
  }

  /**
   * Disable drawing mode
   */
  private disableDrawingMode() {
    // Remove event listeners
    this.domElement.removeEventListener('mousemove', this.mouseMoveHandler)
    this.domElement.removeEventListener('click', this.mouseClickHandler)
    window.removeEventListener('keydown', this.keyDownHandler)
    window.removeEventListener('keyup', this.keyUpHandler)

    // Re-enable orbit controls
    this.orbitControls.enabled = true

    // Remove cursor helper
    this.removeCursorHelper()
  }

  /**
   * Create cursor helper (small sphere that follows mouse)
   */
  private createCursorHelper() {
    if (!this.cursorHelper) {
      const geometry = new THREE.SphereGeometry(2, 8, 8)
      const material = new THREE.MeshBasicMaterial({ color: 0x00ffff })
      this.cursorHelper = new THREE.Mesh(geometry, material)
      this.scene.add(this.cursorHelper)
    }
  }

  /**
   * Remove cursor helper
   */
  private removeCursorHelper() {
    if (this.cursorHelper) {
      this.scene.remove(this.cursorHelper)
      this.cursorHelper.geometry.dispose()
      ;(this.cursorHelper.material as THREE.Material).dispose()
      this.cursorHelper = null
    }
  }

  /**
   * Get 3D point from mouse position (with snapping)
   */
  private getPointFromMouse(event: MouseEvent): THREE.Vector3 | null {
    const rect = this.domElement.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(mouse, this.camera)

    // First, get the raw point from raycasting
    let rawPoint: THREE.Vector3 | null = null

    // Check if there's an active construction plane
    const activePlane = this.planeManager.getActivePlane()

    if (this.drawingMode === '2D') {
      if (activePlane) {
        // Use active construction plane
        rawPoint = this.planeManager.raycastPlane(this.raycaster.ray)
      } else if (this.planeMesh) {
        // Use standard XY/XZ/YZ plane
        const intersects = this.raycaster.intersectObject(this.planeMesh)
        if (intersects.length > 0) {
          rawPoint = intersects[0].point.clone()
        }
      }
    } else if (this.drawingMode === '3D') {
      // 3D mode: place at fixed distance from camera
      const distance = 200
      const direction = new THREE.Vector3()
      this.raycaster.ray.direction.normalize()
      direction.copy(this.raycaster.ray.direction).multiplyScalar(distance)
      rawPoint = this.raycaster.ray.origin.clone().add(direction)
    }

    if (!rawPoint) return null

    // Check for snap points
    const snapResult = this.snappingSystem.findSnapPoint(rawPoint, this.domElement)

    // Return snap point if found, otherwise return raw point
    return snapResult ? snapResult.point : rawPoint
  }

  /**
   * Handle mouse move event
   */
  private handleMouseMove(event: MouseEvent) {
    const point = this.getPointFromMouse(event)

    if (point) {
      this.currentCursorPoint = point

      // Update cursor helper position
      if (this.cursorHelper) {
        this.cursorHelper.position.copy(point)
        this.cursorHelper.visible = true
      }

      // Update preview if drawing
      if (this.isDrawing && this.points.length > 0) {
        this.updatePreview()
      }
    } else {
      // Hide cursor helper if no valid point
      if (this.cursorHelper) {
        this.cursorHelper.visible = false
      }
    }
  }

  /**
   * Handle mouse click event
   */
  private handleMouseClick(event: MouseEvent) {
    // Only handle left clicks
    if (event.button !== 0) return

    const point = this.getPointFromMouse(event)
    if (!point) return

    this.isDrawing = true

    switch (this.activeTool) {
      case 'point':
        this.handlePointClick(point)
        break
      case 'line':
        this.handleLineClick(point)
        break
      case 'polyline':
        this.handlePolylineClick(point)
        break
      case 'circle':
        this.handleCircleClick(point)
        break
      case 'rectangle':
        this.handleRectangleClick(point)
        break
      case 'arc':
        this.handleArcClick(point)
        break
    }
  }

  /**
   * Handle keyboard events
   */
  private handleKeyDown(event: KeyboardEvent) {
    const key = event.key.toLowerCase()

    // Track shift key
    if (event.key === 'Shift') {
      this.shiftKeyPressed = true
    }

    switch (key) {
      case 'escape':
        this.cancelDrawing()
        break
      case 'enter':
        this.finishDrawing()
        break
    }
  }

  /**
   * Handle key up events
   */
  private handleKeyUp(event: KeyboardEvent) {
    // Track shift key release
    if (event.key === 'Shift') {
      this.shiftKeyPressed = false
    }
  }

  /**
   * Handle Point tool click
   */
  private async handlePointClick(point: THREE.Vector3) {
    // If shift key is pressed, show coordinate dialog
    if (this.shiftKeyPressed) {
      const coordinates = await this.coordinateDialog.show(point)
      if (coordinates) {
        point = coordinates
      } else {
        // User cancelled
        return
      }
    }

    // Create point geometry
    const geometry = new THREE.SphereGeometry(3, 8, 8)
    const material = new THREE.MeshBasicMaterial({ color: 0xff00ff })
    const pointMesh = new THREE.Mesh(geometry, material)
    pointMesh.position.copy(point)
    pointMesh.userData.isConstructionPoint = true

    // Complete the point placement
    const shape: DrawingShape = {
      type: 'point',
      geometry: pointMesh,
      points: [point],
      plane: this.activePlane,
      mode: this.drawingMode
    }

    if (this.onShapeComplete) {
      this.onShapeComplete(shape)
    }

    // Point tool doesn't stay active, place one point at a time
    // User can click again to place another point
  }

  /**
   * Handle Line tool click
   */
  private handleLineClick(point: THREE.Vector3) {
    this.points.push(point.clone())
    this.addPointHelper(point)

    if (this.points.length === 2) {
      // Line complete
      this.completeDrawing()
    } else {
      // First point placed, show preview
      this.updatePreview()
    }
  }

  /**
   * Handle Polyline tool click
   */
  private handlePolylineClick(point: THREE.Vector3) {
    this.points.push(point.clone())
    this.addPointHelper(point)
    this.updatePreview()
  }

  /**
   * Handle Circle tool click
   */
  private handleCircleClick(point: THREE.Vector3) {
    this.points.push(point.clone())
    this.addPointHelper(point)

    if (this.points.length === 2) {
      // Circle complete (center + radius point)
      this.completeDrawing()
    } else {
      // Center placed, show preview
      this.updatePreview()
    }
  }

  /**
   * Handle Rectangle tool click
   */
  private handleRectangleClick(point: THREE.Vector3) {
    this.points.push(point.clone())
    this.addPointHelper(point)

    if (this.points.length === 2) {
      // Rectangle complete
      this.completeDrawing()
    } else {
      // First corner placed, show preview
      this.updatePreview()
    }
  }

  /**
   * Handle Arc tool click (mode-dependent)
   */
  private async handleArcClick(point: THREE.Vector3) {
    this.points.push(point.clone())
    this.addPointHelper(point)

    // Center-Start-End mode: need 3 points (center, start, end)
    if (this.arcMode === 'centerStartEnd') {
      if (this.points.length === 3) {
        // Arc complete
        this.completeDrawing()
      } else {
        // Show preview (after center and start are placed)
        this.updatePreview()
      }
    }
    // 3-Point mode: need 3 points that arc passes through
    else if (this.arcMode === 'threePoint') {
      if (this.points.length === 3) {
        // Arc complete
        this.completeDrawing()
      } else {
        // Show preview (after 2 points placed)
        this.updatePreview()
      }
    }
    // Start-End-Radius mode: need 2 points + radius input
    else if (this.arcMode === 'startEndRadius') {
      if (this.points.length === 2) {
        // Prompt for radius
        const radiusStr = prompt('Enter arc radius:', '50')
        if (radiusStr) {
          const radius = parseFloat(radiusStr)
          if (!isNaN(radius) && radius > 0) {
            // Store radius in a temporary property
            ;(this as any).tempArcRadius = radius
            // Arc complete
            this.completeDrawing()
          } else {
            // Invalid radius, remove last point
            this.points.pop()
            this.removeLastPointHelper()
          }
        } else {
          // User cancelled, remove last point
          this.points.pop()
          this.removeLastPointHelper()
        }
      } else {
        // Show preview
        this.updatePreview()
      }
    }
    // TODO: Tangent arc mode
  }

  /**
   * Add point helper (visual marker at placed point)
   */
  private addPointHelper(point: THREE.Vector3) {
    const geometry = new THREE.SphereGeometry(3, 8, 8)
    const material = new THREE.MeshBasicMaterial({ color: 0x00ff00 })
    const helper = new THREE.Mesh(geometry, material)
    helper.position.copy(point)
    this.scene.add(helper)
    this.pointHelpers.push(helper)
  }

  /**
   * Remove last point helper
   */
  private removeLastPointHelper() {
    const helper = this.pointHelpers.pop()
    if (helper) {
      this.scene.remove(helper)
      helper.geometry.dispose()
      ;(helper.material as THREE.Material).dispose()
    }
  }

  /**
   * Update preview geometry
   */
  private updatePreview() {
    // Remove old preview
    if (this.previewGeometry) {
      this.scene.remove(this.previewGeometry)
      this.previewGeometry.geometry.dispose()
      ;(this.previewGeometry.material as THREE.Material).dispose()
      this.previewGeometry = null
    }

    if (!this.currentCursorPoint || this.points.length === 0) return

    switch (this.activeTool) {
      case 'line':
        this.previewLine()
        break
      case 'polyline':
        this.previewPolyline()
        break
      case 'circle':
        this.previewCircle()
        break
      case 'rectangle':
        this.previewRectangle()
        break
      case 'arc':
        this.previewArc()
        break
    }
  }

  /**
   * Preview line from first point to cursor
   */
  private previewLine() {
    if (this.points.length !== 1 || !this.currentCursorPoint) return

    const points = [this.points[0], this.currentCursorPoint]
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineDashedMaterial({
      color: 0xffff00,
      dashSize: 3,
      gapSize: 1
    })
    const line = new THREE.Line(geometry, material)
    line.computeLineDistances()
    this.previewGeometry = line
    this.scene.add(this.previewGeometry)
  }

  /**
   * Preview polyline with line to cursor
   */
  private previewPolyline() {
    if (this.points.length < 1 || !this.currentCursorPoint) return

    const points = [...this.points, this.currentCursorPoint]
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineDashedMaterial({
      color: 0xffff00,
      dashSize: 3,
      gapSize: 1
    })
    const line = new THREE.Line(geometry, material)
    line.computeLineDistances()
    this.previewGeometry = line
    this.scene.add(this.previewGeometry)
  }

  /**
   * Preview circle from center to cursor
   */
  private previewCircle() {
    if (this.points.length !== 1 || !this.currentCursorPoint) return

    const center = this.points[0]
    const radius = center.distanceTo(this.currentCursorPoint)

    const circlePoints = this.createCirclePoints(center, radius)
    const geometry = new THREE.BufferGeometry().setFromPoints(circlePoints)
    const material = new THREE.LineDashedMaterial({
      color: 0xffff00,
      dashSize: 3,
      gapSize: 1
    })
    const line = new THREE.LineLoop(geometry, material)
    line.computeLineDistances()
    this.previewGeometry = line
    this.scene.add(this.previewGeometry)
  }

  /**
   * Preview rectangle from first corner to cursor
   */
  private previewRectangle() {
    if (this.points.length !== 1 || !this.currentCursorPoint) return

    const corner1 = this.points[0]
    const corner2 = this.currentCursorPoint

    const rectanglePoints = this.createRectanglePoints(corner1, corner2)
    const geometry = new THREE.BufferGeometry().setFromPoints(rectanglePoints)
    const material = new THREE.LineDashedMaterial({
      color: 0xffff00,
      dashSize: 3,
      gapSize: 1
    })
    const line = new THREE.LineLoop(geometry, material)
    line.computeLineDistances()
    this.previewGeometry = line
    this.scene.add(this.previewGeometry)
  }

  /**
   * Preview arc (mode-dependent)
   */
  private previewArc() {
    if (!this.currentCursorPoint) return

    // Center-Start-End mode
    if (this.arcMode === 'centerStartEnd') {
      if (this.points.length === 1) {
        // Show radius line from center to cursor
        const points = [this.points[0], this.currentCursorPoint]
        const geometry = new THREE.BufferGeometry().setFromPoints(points)
        const material = new THREE.LineDashedMaterial({
          color: 0xffff00,
          dashSize: 3,
          gapSize: 1
        })
        const line = new THREE.Line(geometry, material)
        line.computeLineDistances()
        this.previewGeometry = line
        this.scene.add(this.previewGeometry)
      } else if (this.points.length === 2) {
        // Show arc from start to cursor
        const center = this.points[0]
        const startPoint = this.points[1]
        const endPoint = this.currentCursorPoint

        const arcPoints = this.createArcPoints(center, startPoint, endPoint)
        const geometry = new THREE.BufferGeometry().setFromPoints(arcPoints)
        const material = new THREE.LineDashedMaterial({
          color: 0xffff00,
          dashSize: 3,
          gapSize: 1
        })
        const line = new THREE.Line(geometry, material)
        line.computeLineDistances()
        this.previewGeometry = line
        this.scene.add(this.previewGeometry)
      }
    }
    // 3-Point mode
    else if (this.arcMode === 'threePoint') {
      if (this.points.length === 2) {
        // Show arc through 2 points + cursor
        const arcPoints = this.createArcPointsFrom3Points(
          this.points[0],
          this.points[1],
          this.currentCursorPoint
        )
        if (arcPoints.length > 0) {
          const geometry = new THREE.BufferGeometry().setFromPoints(arcPoints)
          const material = new THREE.LineDashedMaterial({
            color: 0xffff00,
            dashSize: 3,
            gapSize: 1
          })
          const line = new THREE.Line(geometry, material)
          line.computeLineDistances()
          this.previewGeometry = line
          this.scene.add(this.previewGeometry)
        }
      }
    }
    // Start-End-Radius mode
    else if (this.arcMode === 'startEndRadius') {
      if (this.points.length === 1) {
        // Show line from start to cursor
        const points = [this.points[0], this.currentCursorPoint]
        const geometry = new THREE.BufferGeometry().setFromPoints(points)
        const material = new THREE.LineDashedMaterial({
          color: 0xffff00,
          dashSize: 3,
          gapSize: 1
        })
        const line = new THREE.Line(geometry, material)
        line.computeLineDistances()
        this.previewGeometry = line
        this.scene.add(this.previewGeometry)
      }
    }
  }

  /**
   * Get plane basis vectors (U, V) from normal
   */
  private getPlaneBasis(normal: THREE.Vector3): { u: THREE.Vector3; v: THREE.Vector3 } {
    // Choose an arbitrary vector that's not parallel to normal
    const arbitrary = Math.abs(normal.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0)

    // Calculate U vector (tangent to plane)
    const u = new THREE.Vector3().crossVectors(arbitrary, normal).normalize()

    // Calculate V vector (perpendicular to both normal and U)
    const v = new THREE.Vector3().crossVectors(normal, u).normalize()

    return { u, v }
  }

  /**
   * Create circle points based on active plane
   */
  private createCirclePoints(center: THREE.Vector3, radius: number): THREE.Vector3[] {
    const segments = 64
    const points: THREE.Vector3[] = []

    // Check for active construction plane
    const activePlane = this.planeManager.getActivePlane()

    if (activePlane) {
      // Use construction plane orientation
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)

      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius

        // Point in plane's local coordinates
        const point = center.clone()
          .add(u.clone().multiplyScalar(x))
          .add(v.clone().multiplyScalar(y))

        points.push(point)
      }
    } else {
      // Use standard plane (XY/XZ/YZ)
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2
        const point = new THREE.Vector3()

        switch (this.activePlane) {
          case 'XY':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y + Math.sin(angle) * radius,
              center.z
            )
            break
          case 'XZ':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y,
              center.z + Math.sin(angle) * radius
            )
            break
          case 'YZ':
            point.set(
              center.x,
              center.y + Math.cos(angle) * radius,
              center.z + Math.sin(angle) * radius
            )
            break
        }
        points.push(point)
      }
    }

    return points
  }

  /**
   * Create rectangle points based on active plane
   */
  private createRectanglePoints(corner1: THREE.Vector3, corner2: THREE.Vector3): THREE.Vector3[] {
    const points: THREE.Vector3[] = []

    // Check for active construction plane
    const activePlane = this.planeManager.getActivePlane()

    if (activePlane) {
      // Use construction plane orientation
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)

      // Project corners onto plane to get local coordinates
      const planePoint = activePlane.point
      const v1 = corner1.clone().sub(planePoint)
      const v2 = corner2.clone().sub(planePoint)

      // Get U and V components for each corner
      const u1 = v1.dot(u)
      const v1Comp = v1.dot(v)
      const u2 = v2.dot(u)
      const v2Comp = v2.dot(v)

      // Create rectangle corners in plane's local coordinates
      points.push(
        planePoint.clone().add(u.clone().multiplyScalar(u1)).add(v.clone().multiplyScalar(v1Comp))
      )
      points.push(
        planePoint.clone().add(u.clone().multiplyScalar(u2)).add(v.clone().multiplyScalar(v1Comp))
      )
      points.push(
        planePoint.clone().add(u.clone().multiplyScalar(u2)).add(v.clone().multiplyScalar(v2Comp))
      )
      points.push(
        planePoint.clone().add(u.clone().multiplyScalar(u1)).add(v.clone().multiplyScalar(v2Comp))
      )
    } else {
      // Use standard plane (XY/XZ/YZ)
      switch (this.activePlane) {
        case 'XY':
          points.push(new THREE.Vector3(corner1.x, corner1.y, corner1.z))
          points.push(new THREE.Vector3(corner2.x, corner1.y, corner1.z))
          points.push(new THREE.Vector3(corner2.x, corner2.y, corner1.z))
          points.push(new THREE.Vector3(corner1.x, corner2.y, corner1.z))
          break
        case 'XZ':
          points.push(new THREE.Vector3(corner1.x, corner1.y, corner1.z))
          points.push(new THREE.Vector3(corner2.x, corner1.y, corner1.z))
          points.push(new THREE.Vector3(corner2.x, corner1.y, corner2.z))
          points.push(new THREE.Vector3(corner1.x, corner1.y, corner2.z))
          break
        case 'YZ':
          points.push(new THREE.Vector3(corner1.x, corner1.y, corner1.z))
          points.push(new THREE.Vector3(corner1.x, corner2.y, corner1.z))
          points.push(new THREE.Vector3(corner1.x, corner2.y, corner2.z))
          points.push(new THREE.Vector3(corner1.x, corner1.y, corner2.z))
          break
      }
    }

    return points
  }

  /**
   * Create arc points from 3 points (3-point mode)
   * Calculates circle that passes through all 3 points
   */
  private createArcPointsFrom3Points(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3
  ): THREE.Vector3[] {
    // Calculate circle center and radius from 3 points
    const center = this.calculateCircleCenter(p1, p2, p3)
    if (!center) {
      // Points are collinear, cannot create arc
      return []
    }

    const radius = center.distanceTo(p1)

    // Check for active construction plane
    const activePlane = this.planeManager.getActivePlane()
    const segments = 64
    const points: THREE.Vector3[] = []

    if (activePlane) {
      // Use construction plane orientation
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)

      // Calculate angles for each point in plane's local coordinates
      const v1 = p1.clone().sub(center)
      const v2 = p2.clone().sub(center)
      const v3 = p3.clone().sub(center)

      const angle1 = Math.atan2(v1.dot(v), v1.dot(u))
      const angle2 = Math.atan2(v2.dot(v), v2.dot(u))
      const angle3 = Math.atan2(v3.dot(v), v3.dot(u))

      // Determine arc direction (p1 -> p2 -> p3)
      // Calculate total angle swept
      let totalAngle = 0
      let currentAngle = angle1

      // From p1 to p2
      let diff = angle2 - currentAngle
      if (diff < 0) diff += Math.PI * 2
      totalAngle += diff
      currentAngle = angle2

      // From p2 to p3
      diff = angle3 - currentAngle
      if (diff < 0) diff += Math.PI * 2
      totalAngle += diff

      // Create arc points from p1 to p3
      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = angle1 + totalAngle * t
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius

        const point = center.clone()
          .add(u.clone().multiplyScalar(x))
          .add(v.clone().multiplyScalar(y))

        points.push(point)
      }
    } else {
      // Use standard plane (XY/XZ/YZ)
      const v1 = p1.clone().sub(center)
      const v2 = p2.clone().sub(center)
      const v3 = p3.clone().sub(center)

      let angle1 = 0, angle2 = 0, angle3 = 0

      switch (this.activePlane) {
        case 'XY':
          angle1 = Math.atan2(v1.y, v1.x)
          angle2 = Math.atan2(v2.y, v2.x)
          angle3 = Math.atan2(v3.y, v3.x)
          break
        case 'XZ':
          angle1 = Math.atan2(v1.z, v1.x)
          angle2 = Math.atan2(v2.z, v2.x)
          angle3 = Math.atan2(v3.z, v3.x)
          break
        case 'YZ':
          angle1 = Math.atan2(v1.z, v1.y)
          angle2 = Math.atan2(v2.z, v2.y)
          angle3 = Math.atan2(v3.z, v3.y)
          break
      }

      // Calculate total angle
      let totalAngle = 0
      let currentAngle = angle1

      let diff = angle2 - currentAngle
      if (diff < 0) diff += Math.PI * 2
      totalAngle += diff
      currentAngle = angle2

      diff = angle3 - currentAngle
      if (diff < 0) diff += Math.PI * 2
      totalAngle += diff

      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = angle1 + totalAngle * t
        const point = new THREE.Vector3()

        switch (this.activePlane) {
          case 'XY':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y + Math.sin(angle) * radius,
              center.z
            )
            break
          case 'XZ':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y,
              center.z + Math.sin(angle) * radius
            )
            break
          case 'YZ':
            point.set(
              center.x,
              center.y + Math.cos(angle) * radius,
              center.z + Math.sin(angle) * radius
            )
            break
        }
        points.push(point)
      }
    }

    return points
  }

  /**
   * Calculate circle center from 3 points
   */
  private calculateCircleCenter(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3
  ): THREE.Vector3 | null {
    // Get plane basis
    const activePlane = this.planeManager.getActivePlane()

    let x1: number, y1: number, x2: number, y2: number, x3: number, y3: number
    let planeZ: number = 0

    if (activePlane) {
      // Project points onto construction plane's local 2D coordinates
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)
      const origin = activePlane.point

      const v1 = p1.clone().sub(origin)
      const v2 = p2.clone().sub(origin)
      const v3 = p3.clone().sub(origin)

      x1 = v1.dot(u)
      y1 = v1.dot(v)
      x2 = v2.dot(u)
      y2 = v2.dot(v)
      x3 = v3.dot(u)
      y3 = v3.dot(v)
    } else {
      // Use standard plane coordinates
      switch (this.activePlane) {
        case 'XY':
          x1 = p1.x; y1 = p1.y; planeZ = p1.z
          x2 = p2.x; y2 = p2.y
          x3 = p3.x; y3 = p3.y
          break
        case 'XZ':
          x1 = p1.x; y1 = p1.z; planeZ = p1.y
          x2 = p2.x; y2 = p2.z
          x3 = p3.x; y3 = p3.z
          break
        case 'YZ':
          x1 = p1.y; y1 = p1.z; planeZ = p1.x
          x2 = p2.y; y2 = p2.z
          x3 = p3.y; y3 = p3.z
          break
        default:
          return null
      }
    }

    // Calculate circle center using perpendicular bisectors
    const ma = (y2 - y1) / (x2 - x1)
    const mb = (y3 - y2) / (x3 - x2)

    // Check if points are collinear
    if (Math.abs(ma - mb) < 0.0001) {
      return null
    }

    const cx = (ma * mb * (y1 - y3) + mb * (x1 + x2) - ma * (x2 + x3)) / (2 * (mb - ma))
    const cy = -1 / ma * (cx - (x1 + x2) / 2) + (y1 + y2) / 2

    // Convert back to 3D coordinates
    if (activePlane) {
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)
      const origin = activePlane.point

      return origin.clone()
        .add(u.clone().multiplyScalar(cx))
        .add(v.clone().multiplyScalar(cy))
    } else {
      switch (this.activePlane) {
        case 'XY':
          return new THREE.Vector3(cx, cy, planeZ)
        case 'XZ':
          return new THREE.Vector3(cx, planeZ, cy)
        case 'YZ':
          return new THREE.Vector3(planeZ, cx, cy)
        default:
          return null
      }
    }
  }

  /**
   * Create arc points (center-start-end mode)
   */
  private createArcPoints(
    center: THREE.Vector3,
    startPoint: THREE.Vector3,
    endPoint: THREE.Vector3
  ): THREE.Vector3[] {
    const segments = 64
    const points: THREE.Vector3[] = []

    // Calculate radius from center to start point
    const radius = center.distanceTo(startPoint)

    // Check for active construction plane
    const activePlane = this.planeManager.getActivePlane()

    if (activePlane) {
      // Use construction plane orientation
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)

      // Calculate angles in plane's local coordinates
      const startVec = startPoint.clone().sub(center)
      const endVec = endPoint.clone().sub(center)

      const startAngle = Math.atan2(startVec.dot(v), startVec.dot(u))
      const endAngle = Math.atan2(endVec.dot(v), endVec.dot(u))

      // Ensure we go counterclockwise (positive angle difference)
      let angleDiff = endAngle - startAngle
      if (angleDiff < 0) {
        angleDiff += Math.PI * 2
      }

      // Create arc points
      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = startAngle + angleDiff * t
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius

        // Point in plane's local coordinates
        const point = center.clone()
          .add(u.clone().multiplyScalar(x))
          .add(v.clone().multiplyScalar(y))

        points.push(point)
      }
    } else {
      // Use standard plane (XY/XZ/YZ)
      const startVec = startPoint.clone().sub(center)
      const endVec = endPoint.clone().sub(center)

      let startAngle = 0
      let endAngle = 0

      switch (this.activePlane) {
        case 'XY':
          startAngle = Math.atan2(startVec.y, startVec.x)
          endAngle = Math.atan2(endVec.y, endVec.x)
          break
        case 'XZ':
          startAngle = Math.atan2(startVec.z, startVec.x)
          endAngle = Math.atan2(endVec.z, endVec.x)
          break
        case 'YZ':
          startAngle = Math.atan2(startVec.z, startVec.y)
          endAngle = Math.atan2(endVec.z, endVec.y)
          break
      }

      // Ensure we go counterclockwise (positive angle difference)
      let angleDiff = endAngle - startAngle
      if (angleDiff < 0) {
        angleDiff += Math.PI * 2
      }

      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = startAngle + angleDiff * t
        const point = new THREE.Vector3()

        switch (this.activePlane) {
          case 'XY':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y + Math.sin(angle) * radius,
              center.z
            )
            break
          case 'XZ':
            point.set(
              center.x + Math.cos(angle) * radius,
              center.y,
              center.z + Math.sin(angle) * radius
            )
            break
          case 'YZ':
            point.set(
              center.x,
              center.y + Math.cos(angle) * radius,
              center.z + Math.sin(angle) * radius
            )
            break
        }
        points.push(point)
      }
    }

    return points
  }

  /**
   * Create arc points with radius (start-end-radius mode)
   */
  private createArcPointsWithRadius(
    startPoint: THREE.Vector3,
    endPoint: THREE.Vector3,
    radius: number
  ): THREE.Vector3[] {
    const segments = 64
    const points: THREE.Vector3[] = []

    // Calculate distance between points
    const distance = startPoint.distanceTo(endPoint)

    // Check if radius is valid (must be >= half the distance)
    if (radius < distance / 2) {
      console.warn('Arc radius too small for given points')
      return []
    }

    // Get plane basis
    const activePlane = this.planeManager.getActivePlane()

    if (activePlane) {
      // Use construction plane orientation
      const normal = activePlane.normal
      const { u, v } = this.getPlaneBasis(normal)

      // Vector from start to end in plane coordinates
      const startVec = startPoint.clone().sub(activePlane.point)
      const endVec = endPoint.clone().sub(activePlane.point)

      const startU = startVec.dot(u)
      const startV = startVec.dot(v)
      const endU = endVec.dot(u)
      const endV = endVec.dot(v)

      // Midpoint in plane coordinates
      const midU = (startU + endU) / 2
      const midV = (startV + endV) / 2

      // Perpendicular direction (rotated 90 degrees)
      const dirU = endU - startU
      const dirV = endV - startV
      const perpU = -dirV
      const perpV = dirU
      const perpLen = Math.sqrt(perpU * perpU + perpV * perpV)

      // Distance from midpoint to center
      const h = Math.sqrt(radius * radius - (distance / 2) * (distance / 2))

      // Center in plane coordinates (choose one of two possible centers)
      const centerU = midU + (perpU / perpLen) * h
      const centerV = midV + (perpV / perpLen) * h

      // Convert back to 3D
      const center = activePlane.point.clone()
        .add(u.clone().multiplyScalar(centerU))
        .add(v.clone().multiplyScalar(centerV))

      // Calculate angles
      const startVecFromCenter = startPoint.clone().sub(center)
      const endVecFromCenter = endPoint.clone().sub(center)

      const startAngle = Math.atan2(startVecFromCenter.dot(v), startVecFromCenter.dot(u))
      const endAngle = Math.atan2(endVecFromCenter.dot(v), endVecFromCenter.dot(u))

      // Calculate angle difference (counterclockwise)
      let angleDiff = endAngle - startAngle
      if (angleDiff < 0) angleDiff += Math.PI * 2

      // Create arc points
      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = startAngle + angleDiff * t
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius

        const point = center.clone()
          .add(u.clone().multiplyScalar(x))
          .add(v.clone().multiplyScalar(y))

        points.push(point)
      }
    } else {
      // Use standard plane (XY/XZ/YZ)
      let startX: number, startY: number, endX: number, endY: number
      let planeZ: number = 0

      switch (this.activePlane) {
        case 'XY':
          startX = startPoint.x; startY = startPoint.y
          endX = endPoint.x; endY = endPoint.y
          planeZ = startPoint.z
          break
        case 'XZ':
          startX = startPoint.x; startY = startPoint.z
          endX = endPoint.x; endY = endPoint.z
          planeZ = startPoint.y
          break
        case 'YZ':
          startX = startPoint.y; startY = startPoint.z
          endX = endPoint.y; endY = endPoint.z
          planeZ = startPoint.x
          break
        default:
          return []
      }

      // Calculate center
      const midX = (startX + endX) / 2
      const midY = (startY + endY) / 2

      const dirX = endX - startX
      const dirY = endY - startY
      const perpX = -dirY
      const perpY = dirX
      const perpLen = Math.sqrt(perpX * perpX + perpY * perpY)

      const h = Math.sqrt(radius * radius - (distance / 2) * (distance / 2))
      const centerX = midX + (perpX / perpLen) * h
      const centerY = midY + (perpY / perpLen) * h

      // Calculate angles
      const startAngle = Math.atan2(startY - centerY, startX - centerX)
      const endAngle = Math.atan2(endY - centerY, endX - centerX)

      let angleDiff = endAngle - startAngle
      if (angleDiff < 0) angleDiff += Math.PI * 2

      for (let i = 0; i <= segments; i++) {
        const t = i / segments
        const angle = startAngle + angleDiff * t
        const x = centerX + Math.cos(angle) * radius
        const y = centerY + Math.sin(angle) * radius

        const point = new THREE.Vector3()
        switch (this.activePlane) {
          case 'XY':
            point.set(x, y, planeZ)
            break
          case 'XZ':
            point.set(x, planeZ, y)
            break
          case 'YZ':
            point.set(planeZ, x, y)
            break
        }
        points.push(point)
      }
    }

    return points
  }

  /**
   * Finish the current drawing (for polyline)
   */
  finishDrawing() {
    if (!this.isDrawing || this.points.length < 2) {
      console.warn('Cannot finish: Need at least 2 points')
      return
    }

    if (this.activeTool === 'polyline') {
      this.completeDrawing()
    }
  }

  /**
   * Complete the current drawing
   */
  private completeDrawing() {
    if (this.points.length < 2) return

    let geometry: THREE.Line | THREE.LineLoop

    switch (this.activeTool) {
      case 'line':
      case 'polyline':
        geometry = this.createLineGeometry()
        break
      case 'circle':
        geometry = this.createCircleGeometry()
        break
      case 'rectangle':
        geometry = this.createRectangleGeometry()
        break
      case 'arc':
        geometry = this.createArcGeometry()
        break
      default:
        return
    }

    // Create drawing shape
    const shape: DrawingShape = {
      type: this.activeTool,
      geometry,
      points: [...this.points],
      plane: this.activePlane,
      mode: this.drawingMode
    }

    // Call completion callback
    if (this.onShapeComplete) {
      this.onShapeComplete(shape)
    }

    // Reset drawing state
    this.resetDrawingState()
  }

  /**
   * Create line/polyline geometry
   */
  private createLineGeometry(): THREE.Line {
    const geometry = new THREE.BufferGeometry().setFromPoints(this.points)
    const material = new THREE.LineBasicMaterial({
      color: 0x00ff00,
      linewidth: 2
    })
    return new THREE.Line(geometry, material)
  }

  /**
   * Create circle geometry
   */
  private createCircleGeometry(): THREE.LineLoop {
    const center = this.points[0]
    const radius = center.distanceTo(this.points[1])
    const circlePoints = this.createCirclePoints(center, radius)

    const geometry = new THREE.BufferGeometry().setFromPoints(circlePoints)
    const material = new THREE.LineBasicMaterial({
      color: 0x00ff00,
      linewidth: 2
    })
    return new THREE.LineLoop(geometry, material)
  }

  /**
   * Create rectangle geometry
   */
  private createRectangleGeometry(): THREE.LineLoop {
    const rectanglePoints = this.createRectanglePoints(this.points[0], this.points[1])

    const geometry = new THREE.BufferGeometry().setFromPoints(rectanglePoints)
    const material = new THREE.LineBasicMaterial({
      color: 0x00ff00,
      linewidth: 2
    })
    return new THREE.LineLoop(geometry, material)
  }

  /**
   * Create arc geometry (mode-dependent)
   */
  private createArcGeometry(): THREE.Line {
    let arcPoints: THREE.Vector3[] = []

    if (this.arcMode === 'centerStartEnd') {
      // Center-Start-End mode
      const center = this.points[0]
      const startPoint = this.points[1]
      const endPoint = this.points[2]
      arcPoints = this.createArcPoints(center, startPoint, endPoint)
    } else if (this.arcMode === 'threePoint') {
      // 3-Point mode
      const p1 = this.points[0]
      const p2 = this.points[1]
      const p3 = this.points[2]
      arcPoints = this.createArcPointsFrom3Points(p1, p2, p3)
    } else if (this.arcMode === 'startEndRadius') {
      // Start-End-Radius mode
      const startPoint = this.points[0]
      const endPoint = this.points[1]
      const radius = (this as any).tempArcRadius || 50
      arcPoints = this.createArcPointsWithRadius(startPoint, endPoint, radius)
      // Clean up temp property
      delete (this as any).tempArcRadius
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(arcPoints)
    const material = new THREE.LineBasicMaterial({
      color: 0x00ff00,
      linewidth: 2
    })

    const line = new THREE.Line(geometry, material)

    // Store arc metadata for snapping (center and radius calculation)
    if (arcPoints.length > 0) {
      line.userData.isArc = true
      // Calculate center and radius from arc points (approximate)
      if (this.arcMode === 'centerStartEnd') {
        line.userData.center = this.points[0]
        line.userData.radius = this.points[0].distanceTo(this.points[1])
      } else if (this.arcMode === 'threePoint') {
        const center = this.calculateCircleCenter(this.points[0], this.points[1], this.points[2])
        if (center) {
          line.userData.center = center
          line.userData.radius = center.distanceTo(this.points[0])
        }
      } else if (this.arcMode === 'startEndRadius') {
        // Center is calculated in createArcPointsWithRadius, but we can approximate
        line.userData.radius = (this as any).tempArcRadius || 50
      }
    }

    return line
  }

  /**
   * Cancel the current drawing
   */
  cancelDrawing() {
    this.resetDrawingState()
  }

  /**
   * Reset drawing state
   */
  private resetDrawingState() {
    this.isDrawing = false
    this.points = []
    this.currentCursorPoint = null

    // Remove preview
    if (this.previewGeometry) {
      this.scene.remove(this.previewGeometry)
      this.previewGeometry.geometry.dispose()
      ;(this.previewGeometry.material as THREE.Material).dispose()
      this.previewGeometry = null
    }

    // Remove point helpers
    this.pointHelpers.forEach(helper => {
      this.scene.remove(helper)
      helper.geometry.dispose()
      ;(helper.material as THREE.Material).dispose()
    })
    this.pointHelpers = []
  }

  /**
   * Get current tool
   */
  getActiveTool(): DrawingToolType {
    return this.activeTool
  }

  /**
   * Get current mode
   */
  getDrawingMode(): DrawingMode {
    return this.drawingMode
  }

  /**
   * Get active plane
   */
  getActivePlane(): ActivePlane {
    return this.activePlane
  }

  /**
   * Clean up resources
   */
  dispose() {
    this.disableDrawingMode()
    this.resetDrawingState()

    if (this.planeMesh) {
      this.scene.remove(this.planeMesh)
      this.planeMesh.geometry.dispose()
      ;(this.planeMesh.material as THREE.Material).dispose()
      this.planeMesh = null
    }

    // Dispose snapping system, coordinate dialog, and plane manager
    this.snappingSystem.dispose()
    this.coordinateDialog.dispose()
    this.planeManager.dispose()
  }

  /**
   * Get snapping system (for external access)
   */
  getSnappingSystem(): SnappingSystem {
    return this.snappingSystem
  }

  /**
   * Get plane manager (for external access)
   */
  getPlaneManager(): PlaneManager {
    return this.planeManager
  }

  /**
   * Get arc creation mode
   */
  getArcMode(): ArcCreationMode {
    return this.arcMode
  }

  /**
   * Set arc creation mode
   */
  setArcMode(mode: ArcCreationMode) {
    this.arcMode = mode
    console.log(`🌀 Arc mode: ${mode}`)
  }
}
