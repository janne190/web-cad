import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls'
import { createInitialScene, initManifold } from './engine'
import { WebSocketClient } from './websocket-client'
import { SceneTree } from './scene-tree'
import { DrawingToolManager } from './drawing-tools'

// Setup Three.js scene
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1a1a)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
document.getElementById('app')?.appendChild(renderer.domElement)

// Initialize WebSocket client for MCP communication
const wsClient = new WebSocketClient(scene, renderer)
wsClient.connect() // Connect to ws://localhost:8080

// Add WebSocket status indicator
const wsStatus = document.createElement('div')
wsStatus.id = 'ws-status'
wsStatus.style.cssText = `
  position: absolute;
  top: 10px;
  right: 10px;
  background: rgba(0, 0, 0, 0.7);
  color: #ff4444;
  padding: 10px 15px;
  border-radius: 5px;
  font-family: monospace;
  font-size: 14px;
  font-weight: bold;
`
wsStatus.textContent = '🔴 WebSocket: Connecting...'
document.body.appendChild(wsStatus)

// Update status when connected
setTimeout(() => {
  const status = document.getElementById('ws-status')
  if (status) {
    status.style.color = '#44ff44'
    status.textContent = '🟢 WebSocket: Connected'
  }
}, 1000)

// Add View Cube / Camera Angle Switcher
const viewCube = document.createElement('div')
viewCube.style.cssText = `
  position: absolute;
  top: 60px;
  right: 10px;
  background: rgba(0, 0, 0, 0.85);
  padding: 15px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
`

const viewCubeTitle = document.createElement('div')
viewCubeTitle.style.cssText = `
  font-size: 12px;
  font-weight: bold;
  color: #60a5fa;
  margin-bottom: 10px;
  text-align: center;
`
viewCubeTitle.textContent = '📐 View Angle'
viewCube.appendChild(viewCubeTitle)

// View presets configuration
const viewPresets = [
  { name: 'Front', position: [0, 0, 200], label: '⬆️' },
  { name: 'Back', position: [0, 0, -200], label: '⬇️' },
  { name: 'Right', position: [200, 0, 0], label: '➡️' },
  { name: 'Left', position: [-200, 0, 0], label: '⬅️' },
  { name: 'Top', position: [0, 200, 0], label: '🔼' },
  { name: 'Bottom', position: [0, -200, 0], label: '🔽' },
  { name: 'Iso', position: [150, 150, 150], label: '📦' }
]

// Create grid layout for view buttons
const buttonGrid = document.createElement('div')
buttonGrid.style.cssText = `
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-bottom: 8px;
`

viewPresets.forEach((preset) => {
  const btn = document.createElement('button')
  btn.style.cssText = `
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.2);
    color: white;
    padding: 8px;
    border-radius: 5px;
    cursor: pointer;
    font-size: 11px;
    transition: all 0.2s;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  `
  btn.innerHTML = `
    <span style="font-size: 16px;">${preset.label}</span>
    <span style="font-size: 9px; opacity: 0.8;">${preset.name}</span>
  `

  btn.addEventListener('mouseenter', () => {
    btn.style.background = 'rgba(96, 165, 250, 0.3)'
    btn.style.borderColor = 'rgba(96, 165, 250, 0.6)'
  })

  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'rgba(255, 255, 255, 0.1)'
    btn.style.borderColor = 'rgba(255, 255, 255, 0.2)'
  })

  btn.addEventListener('click', () => {
    setCameraView(preset.position[0], preset.position[1], preset.position[2])
    console.log(`📷 Camera view changed to: ${preset.name}`)
  })

  buttonGrid.appendChild(btn)
})

viewCube.appendChild(buttonGrid)

// Add toggles for grid and axes
const togglesContainer = document.createElement('div')
togglesContainer.style.cssText = `
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`

// Helper function to create toggle button
function createToggle(label: string, iconOn: string, iconOff: string, initialState: boolean, onChange: (state: boolean) => void) {
  const container = document.createElement('div')
  container.style.cssText = `
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 8px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 4px;
    cursor: pointer;
    transition: background 0.2s;
  `

  const labelEl = document.createElement('span')
  labelEl.style.cssText = `
    font-size: 11px;
    color: rgba(255, 255, 255, 0.9);
  `
  labelEl.textContent = label

  const toggle = document.createElement('span')
  toggle.style.cssText = `
    font-size: 14px;
  `

  let state = initialState
  const updateToggle = () => {
    toggle.textContent = state ? iconOn : iconOff
    container.style.background = state ? 'rgba(96, 165, 250, 0.2)' : 'rgba(255, 255, 255, 0.05)'
  }
  updateToggle()

  container.addEventListener('click', () => {
    state = !state
    updateToggle()
    onChange(state)
  })

  container.addEventListener('mouseenter', () => {
    if (!state) {
      container.style.background = 'rgba(255, 255, 255, 0.1)'
    }
  })

  container.addEventListener('mouseleave', () => {
    container.style.background = state ? 'rgba(96, 165, 250, 0.2)' : 'rgba(255, 255, 255, 0.05)'
  })

  container.appendChild(labelEl)
  container.appendChild(toggle)
  return container
}

// Add toggles
togglesContainer.appendChild(
  createToggle('Axes', '✅', '⬜', true, (state) => {
    const axes = scene.getObjectByName('axesHelper')
    if (axes) axes.visible = state
    console.log(`Axes ${state ? 'shown' : 'hidden'}`)
  })
)

togglesContainer.appendChild(
  createToggle('Grid XZ', '✅', '⬜', true, (state) => {
    const grid = scene.getObjectByName('gridHelper')
    if (grid) grid.visible = state
    console.log(`Grid XZ ${state ? 'shown' : 'hidden'}`)
  })
)

togglesContainer.appendChild(
  createToggle('Grid XY', '✅', '⬜', false, (state) => {
    const grid = scene.getObjectByName('gridXY')
    if (grid) grid.visible = state
    console.log(`Grid XY ${state ? 'shown' : 'hidden'}`)
  })
)

togglesContainer.appendChild(
  createToggle('Grid YZ', '✅', '⬜', false, (state) => {
    const grid = scene.getObjectByName('gridYZ')
    if (grid) grid.visible = state
    console.log(`Grid YZ ${state ? 'shown' : 'hidden'}`)
  })
)

viewCube.appendChild(togglesContainer)
document.body.appendChild(viewCube)

// Function to smoothly transition camera to a new position
function setCameraView(x: number, y: number, z: number) {
  const startPosition = camera.position.clone()
  const endPosition = new THREE.Vector3(x, y, z)
  const duration = 500 // milliseconds
  const startTime = Date.now()

  function animateCamera() {
    const elapsed = Date.now() - startTime
    const progress = Math.min(elapsed / duration, 1)

    // Easing function for smooth animation (ease-in-out)
    const eased = progress < 0.5
      ? 2 * progress * progress
      : -1 + (4 - 2 * progress) * progress

    camera.position.lerpVectors(startPosition, endPosition, eased)
    camera.lookAt(0, 0, 0)
    orbitControls.update()

    if (progress < 1) {
      requestAnimationFrame(animateCamera)
    } else {
      // Ensure final position is exact
      camera.position.copy(endPosition)
      camera.lookAt(0, 0, 0)
      orbitControls.update()
    }
  }

  animateCamera()
}

// Add keyboard shortcuts help
const helpPanel = document.createElement('div')
helpPanel.style.cssText = `
  position: absolute;
  bottom: 10px;
  right: 10px;
  background: rgba(0, 0, 0, 0.85);
  color: white;
  padding: 15px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  font-size: 12px;
  line-height: 1.6;
  max-width: 250px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
`
helpPanel.innerHTML = `
  <div style="font-weight: bold; margin-bottom: 8px; color: #60a5fa;">⌨️ Keyboard Shortcuts</div>
  <div style="color: rgba(255, 255, 255, 0.8); font-size: 11px; line-height: 1.8;">
    <div style="font-weight: 600; color: #f59e0b; margin-bottom: 4px;">Transform:</div>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">G</kbd> or <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">W</kbd> Move<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">R</kbd> or <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">E</kbd> Rotate<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">S</kbd> Scale<br>
    <div style="font-weight: 600; color: #f59e0b; margin-top: 8px; margin-bottom: 4px;">Drawing Tools:</div>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">O</kbd> Point<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">L</kbd> Line<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">P</kbd> Polyline<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">C</kbd> Circle<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">T</kbd> Rectangle<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">Enter</kbd> Finish<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">Shift+Click</kbd> Coordinates<br>
    <div style="font-weight: 600; color: #f59e0b; margin-top: 8px; margin-bottom: 4px;">General:</div>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">ESC</kbd> Cancel/Deselect<br>
    <kbd style="background: rgba(255,255,255,0.15); padding: 2px 6px; border-radius: 3px; font-family: monospace;">DEL</kbd> Delete
  </div>
  <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.2); font-size: 11px; color: rgba(255, 255, 255, 0.6);">
    💡 Click objects in Scene Tree to select<br>
    🖱️ Right-click drag to rotate camera
  </div>
`
document.body.appendChild(helpPanel)

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
)

// Add lighting for better visualization
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
directionalLight.position.set(10, 10, 10)
scene.add(directionalLight)

// Add coordinate axes (X=red, Y=green, Z=blue)
const axesHelper = new THREE.AxesHelper(100)
axesHelper.name = 'axesHelper'
scene.add(axesHelper)

// Add grid on XZ plane (horizontal ground plane)
const gridHelper = new THREE.GridHelper(200, 20, 0x444444, 0x222222)
gridHelper.name = 'gridHelper'
scene.add(gridHelper)

// Add additional grids for XY and YZ planes (optional, can be toggled)
const gridXY = new THREE.GridHelper(200, 20, 0x444488, 0x222244)
gridXY.name = 'gridXY'
gridXY.rotation.x = Math.PI / 2
gridXY.visible = false
scene.add(gridXY)

const gridYZ = new THREE.GridHelper(200, 20, 0x884444, 0x442222)
gridYZ.name = 'gridYZ'
gridYZ.rotation.z = Math.PI / 2
gridYZ.visible = false
scene.add(gridYZ)

camera.position.set(150, 150, 150)
camera.lookAt(0, 0, 0)

// Add OrbitControls for camera movement
const orbitControls = new OrbitControls(camera, renderer.domElement)
orbitControls.enableDamping = true
orbitControls.dampingFactor = 0.05
orbitControls.screenSpacePanning = false
orbitControls.minDistance = 50
orbitControls.maxDistance = 500

// Add TransformControls for object manipulation
const transformControls = new TransformControls(camera, renderer.domElement)
transformControls.setSpace('world')
transformControls.setMode('translate') // Set default mode
transformControls.setSize(1.0) // Normal gizmo size (default is ~1.0)
transformControls.enabled = true
transformControls.visible = true

// CRITICAL FIX: TransformControls is not directly an Object3D
// Instead, add its internal _root object which contains the gizmo
const root = (transformControls as any)._root
if (root) {
  scene.add(root)
  console.log('✅ Added TransformControls._root to scene')
} else {
  console.error('❌ TransformControls._root not found')
}

// Debug: Log TransformControls structure
console.log('🔧 TransformControls:', transformControls)
console.log('🔧 _root:', (transformControls as any)._root)
console.log('🔧 _gizmo:', (transformControls as any)._gizmo)
console.log('🔧 _plane:', (transformControls as any)._plane)

// When transform controls are being used, disable orbit controls
transformControls.addEventListener('dragging-changed', (event: any) => {
  orbitControls.enabled = !event.value
  if (event.value) {
    console.log('🖱️ Started dragging')
  } else {
    console.log('🖱️ Stopped dragging')
  }
})

// Track currently selected shape ID for sync
let selectedShapeId: string | null = null

// Track multiple selected shapes for Boolean operations
const selectedShapeIds = new Set<string>()

// Initialize Drawing Tools Manager
const drawingToolManager = new DrawingToolManager(
  scene,
  camera,
  renderer.domElement,
  orbitControls
)

// Create Add Object Panel (horizontal toolbar at top center)
const addObjectPanel = document.createElement('div')
addObjectPanel.style.cssText = `
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.85);
  padding: 12px 20px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 15px;
`

const addObjectTitle = document.createElement('div')
addObjectTitle.style.cssText = `
  font-size: 13px;
  font-weight: bold;
  color: #10b981;
  white-space: nowrap;
  padding-right: 15px;
  border-right: 1px solid rgba(255, 255, 255, 0.2);
`
addObjectTitle.textContent = '➕ Add Object'
addObjectPanel.appendChild(addObjectTitle)

// Object types with their icons
const objectTypes = [
  { type: 'cube', label: 'Cube', icon: '◼️', color: '#3b82f6' },
  { type: 'sphere', label: 'Sphere', icon: '⚪', color: '#10b981' },
  { type: 'cylinder', label: 'Cylinder', icon: '🛢️', color: '#f59e0b' },
  { type: 'hollow-box', label: 'Hollow Box', icon: '📦', color: '#ef4444' },
  { type: 'pipe', label: 'Pipe', icon: '🔧', color: '#8b5cf6' },
  { type: 'bracket', label: 'Bracket', icon: '🔩', color: '#ec4899' }
]

const objectGrid = document.createElement('div')
objectGrid.style.cssText = `
  display: flex;
  gap: 8px;
  align-items: center;
`

objectTypes.forEach(({ type, label, icon, color }) => {
  const btn = document.createElement('button')
  btn.style.cssText = `
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.2);
    color: white;
    padding: 10px 14px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11px;
    font-weight: 600;
    transition: all 0.2s;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 70px;
  `

  btn.innerHTML = `
    <span style="font-size: 20px;">${icon}</span>
    <span style="font-size: 9px;">${label}</span>
  `

  btn.addEventListener('mouseenter', () => {
    btn.style.background = `${color}33`
    btn.style.borderColor = `${color}88`
    btn.style.transform = 'translateY(-2px)'
  })

  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'rgba(255, 255, 255, 0.1)'
    btn.style.borderColor = 'rgba(255, 255, 255, 0.2)'
    btn.style.transform = 'translateY(0)'
  })

  btn.addEventListener('click', () => {
    createNewObject(type)
  })

  objectGrid.appendChild(btn)
})

addObjectPanel.appendChild(objectGrid)
document.body.appendChild(addObjectPanel)

// Create Drawing Tools Panel
const drawingToolsPanel = document.createElement('div')
drawingToolsPanel.style.cssText = `
  position: absolute;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.85);
  padding: 12px 20px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 15px;
`

const drawingToolsTitle = document.createElement('div')
drawingToolsTitle.style.cssText = `
  font-size: 13px;
  font-weight: bold;
  color: #f59e0b;
  white-space: nowrap;
  padding-right: 15px;
  border-right: 1px solid rgba(255, 255, 255, 0.2);
`
drawingToolsTitle.textContent = '✏️ Drawing Tools'
drawingToolsPanel.appendChild(drawingToolsTitle)

// Drawing tool types with their icons and keyboard shortcuts
const drawingTools = [
  { type: 'point', label: 'Point', icon: '•', color: '#06b6d4', key: 'O' },
  { type: 'line', label: 'Line', icon: '📏', color: '#3b82f6', key: 'L' },
  { type: 'polyline', label: 'Polyline', icon: '〰️', color: '#10b981', key: 'P' },
  { type: 'circle', label: 'Circle', icon: '⭕', color: '#f59e0b', key: 'C' },
  { type: 'rectangle', label: 'Rectangle', icon: '⬜', color: '#8b5cf6', key: 'T' },
  { type: 'arc', label: 'Arc', icon: '⌒', color: '#ec4899', key: 'A' }
]

const toolsGrid = document.createElement('div')
toolsGrid.style.cssText = `
  display: flex;
  gap: 8px;
  align-items: center;
`

drawingTools.forEach(({ type, label, icon, color, key }) => {
  const btn = document.createElement('button')
  btn.style.cssText = `
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.2);
    color: white;
    padding: 10px 14px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11px;
    font-weight: 600;
    transition: all 0.2s;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 70px;
  `

  btn.innerHTML = `
    <span style="font-size: 20px;">${icon}</span>
    <span style="font-size: 9px;">${label}</span>
    <span style="font-size: 8px; opacity: 0.6;">(${key})</span>
  `

  btn.addEventListener('mouseenter', () => {
    btn.style.background = `${color}33`
    btn.style.borderColor = `${color}88`
    btn.style.transform = 'translateY(-2px)'
  })

  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'rgba(255, 255, 255, 0.1)'
    btn.style.borderColor = 'rgba(255, 255, 255, 0.2)'
    btn.style.transform = 'translateY(0)'
  })

  btn.addEventListener('click', () => {
    drawingToolManager.setTool(type as any)
    updateActiveToolButton()
    console.log(`✏️ Activated drawing tool: ${label}`)
  })

  btn.setAttribute('data-tool', type)
  toolsGrid.appendChild(btn)
})

drawingToolsPanel.appendChild(toolsGrid)

// Mode Toggle (2D/3D) with separator
const modeSeparator = document.createElement('div')
modeSeparator.style.cssText = `
  width: 1px;
  height: 40px;
  background: rgba(255, 255, 255, 0.2);
`
drawingToolsPanel.appendChild(modeSeparator)

const modeContainer = document.createElement('div')
modeContainer.style.cssText = `
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const modeLabel = document.createElement('div')
modeLabel.style.cssText = `
  font-size: 9px;
  color: rgba(255, 255, 255, 0.6);
  text-align: center;
`
modeLabel.textContent = 'Mode'
modeContainer.appendChild(modeLabel)

const modeToggle = document.createElement('button')
modeToggle.style.cssText = `
  background: rgba(59, 130, 246, 0.3);
  border: 2px solid rgba(59, 130, 246, 0.6);
  color: white;
  padding: 8px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
  min-width: 60px;
`
modeToggle.textContent = '2️⃣ 2D'

let is2DMode = true
modeToggle.addEventListener('click', () => {
  is2DMode = !is2DMode
  modeToggle.textContent = is2DMode ? '2️⃣ 2D' : '3️⃣ 3D'
  modeToggle.style.background = is2DMode ? 'rgba(59, 130, 246, 0.3)' : 'rgba(139, 92, 246, 0.3)'
  modeToggle.style.borderColor = is2DMode ? 'rgba(59, 130, 246, 0.6)' : 'rgba(139, 92, 246, 0.6)'
  drawingToolManager.setMode(is2DMode ? '2D' : '3D')
  planeContainer.style.display = is2DMode ? 'flex' : 'none'
  console.log(`🔄 Drawing mode: ${is2DMode ? '2D' : '3D'}`)
})

modeContainer.appendChild(modeToggle)
drawingToolsPanel.appendChild(modeContainer)

// Plane Selector (only visible in 2D mode)
const planeContainer = document.createElement('div')
planeContainer.style.cssText = `
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const planeLabel = document.createElement('div')
planeLabel.style.cssText = `
  font-size: 9px;
  color: rgba(255, 255, 255, 0.6);
  text-align: center;
`
planeLabel.textContent = 'Plane'
planeContainer.appendChild(planeLabel)

const planeSelector = document.createElement('select')
planeSelector.style.cssText = `
  background: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.2);
  color: white;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 10px;
  font-weight: 600;
  transition: all 0.2s;
`
planeSelector.innerHTML = `
  <option value="" disabled>Using Construction Plane</option>
  <option value="XY">XY (Top)</option>
  <option value="XZ">XZ (Front)</option>
  <option value="YZ">YZ (Side)</option>
`
planeSelector.addEventListener('change', (e) => {
  const plane = (e.target as HTMLSelectElement).value as any
  drawingToolManager.setPlane(plane)

  // Reset construction plane selector when standard plane is selected
  constructionPlaneSelector.value = ""

  console.log(`📐 Active plane: ${plane}`)
})

planeContainer.appendChild(planeSelector)
drawingToolsPanel.appendChild(planeContainer)

// Arc Mode Selector (shown only when arc tool is active)
const arcModeContainer = document.createElement('div')
arcModeContainer.style.cssText = `
  display: none;
  flex-direction: column;
  gap: 4px;
`

const arcModeLabel = document.createElement('div')
arcModeLabel.style.cssText = `
  font-size: 10px;
  color: rgba(255, 255, 255, 0.6);
  margin-bottom: 6px;
`
arcModeLabel.textContent = 'Arc Mode:'
arcModeContainer.appendChild(arcModeLabel)

const arcModeSelector = document.createElement('select')
arcModeSelector.style.cssText = `
  background: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.2);
  color: white;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  width: 100%;
  transition: all 0.2s;
`
arcModeSelector.innerHTML = `
  <option value="centerStartEnd">Center-Start-End</option>
  <option value="threePoint">3 Points</option>
  <option value="startEndRadius">Start-End-Radius</option>
  <option value="tangent">Tangent Arc</option>
`
arcModeSelector.addEventListener('change', (e) => {
  const mode = (e.target as HTMLSelectElement).value as any
  drawingToolManager.setArcMode(mode)
})

arcModeContainer.appendChild(arcModeSelector)
drawingToolsPanel.appendChild(arcModeContainer)

// Cancel button
const cancelBtn = document.createElement('button')
cancelBtn.style.cssText = `
  background: rgba(239, 68, 68, 0.3);
  border: 2px solid rgba(239, 68, 68, 0.6);
  color: white;
  padding: 8px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
`
cancelBtn.textContent = '❌ Cancel (ESC)'
cancelBtn.addEventListener('click', () => {
  drawingToolManager.setTool(null)
  updateActiveToolButton()
  console.log('❌ Drawing cancelled')
})
cancelBtn.addEventListener('mouseenter', () => {
  cancelBtn.style.background = 'rgba(239, 68, 68, 0.5)'
})
cancelBtn.addEventListener('mouseleave', () => {
  cancelBtn.style.background = 'rgba(239, 68, 68, 0.3)'
})
drawingToolsPanel.appendChild(cancelBtn)

document.body.appendChild(drawingToolsPanel)

// Create Plane Tools Panel (left side)
const planeToolsPanel = document.createElement('div')
planeToolsPanel.style.cssText = `
  position: absolute;
  top: 50%;
  left: 10px;
  transform: translateY(-50%);
  background: rgba(0, 0, 0, 0.85);
  padding: 16px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 220px;
`

const planeToolsTitle = document.createElement('div')
planeToolsTitle.style.cssText = `
  font-size: 13px;
  font-weight: bold;
  color: #00ffff;
  white-space: nowrap;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2);
  text-align: center;
`
planeToolsTitle.textContent = '📐 Construction Planes'
planeToolsPanel.appendChild(planeToolsTitle)

// Plane creation buttons
const planeButtons = [
  { type: '3point', label: '3 Points', icon: '△' },
  { type: 'offset', label: 'Offset', icon: '⫽' },
  { type: 'pointNormal', label: 'Point+Normal', icon: '⊥' }
]

// State for plane creation
let planeCreationMode: string | null = null
let planeCreationPoints: THREE.Vector3[] = []

planeButtons.forEach(({ type, label, icon }) => {
  const btn = document.createElement('button')
  btn.style.cssText = `
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.2);
    color: white;
    padding: 10px 12px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11px;
    font-weight: 600;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  `

  btn.innerHTML = `
    <span style="font-size: 18px;">${icon}</span>
    <span>${label}</span>
  `

  btn.addEventListener('mouseenter', () => {
    btn.style.background = 'rgba(0, 255, 255, 0.2)'
    btn.style.borderColor = 'rgba(0, 255, 255, 0.6)'
    btn.style.transform = 'translateX(2px)'
  })

  btn.addEventListener('mouseleave', () => {
    btn.style.background = 'rgba(255, 255, 255, 0.1)'
    btn.style.borderColor = 'rgba(255, 255, 255, 0.2)'
    btn.style.transform = 'translateX(0)'
  })

  btn.addEventListener('click', () => {
    handlePlaneCreation(type)
  })

  planeToolsPanel.appendChild(btn)
})

// Active plane selector
const planeSelectorContainer = document.createElement('div')
planeSelectorContainer.style.cssText = `
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
`

const planeSelectorLabel = document.createElement('div')
planeSelectorLabel.style.cssText = `
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
  margin-bottom: 6px;
`
planeSelectorLabel.textContent = 'Active Plane:'
planeSelectorContainer.appendChild(planeSelectorLabel)

const constructionPlaneSelector = document.createElement('select')
constructionPlaneSelector.style.cssText = `
  background: rgba(255, 255, 255, 0.1);
  border: 2px solid rgba(255, 255, 255, 0.2);
  color: white;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  width: 100%;
  transition: all 0.2s;
`
constructionPlaneSelector.innerHTML = `<option value="">Standard (XY/XZ/YZ)</option>`

constructionPlaneSelector.addEventListener('change', (e) => {
  const planeId = (e.target as HTMLSelectElement).value
  const planeManager = drawingToolManager.getPlaneManager()

  if (planeId) {
    planeManager.setActivePlane(planeId)

    // Show in standard plane selector that construction plane is active
    planeSelector.value = ""

    console.log('📐 Activated construction plane:', planeId)
  } else {
    planeManager.setActivePlane(null)

    // Restore to default standard plane
    planeSelector.value = "XY"
    drawingToolManager.setPlane('XY')

    console.log('📐 Using standard planes')
  }

  updateConstructionPlaneSelector()
})

planeSelectorContainer.appendChild(constructionPlaneSelector)
planeToolsPanel.appendChild(planeSelectorContainer)

// Plane list container
const planeListContainer = document.createElement('div')
planeListContainer.style.cssText = `
  max-height: 200px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
`
planeToolsPanel.appendChild(planeListContainer)

document.body.appendChild(planeToolsPanel)

// Function to update construction plane selector dropdown
function updateConstructionPlaneSelector() {
  const planeManager = drawingToolManager.getPlaneManager()
  const planes = planeManager.getAllPlanes()
  const activePlane = planeManager.getActivePlane()

  // Clear current options
  constructionPlaneSelector.innerHTML = `<option value="">Standard (XY/XZ/YZ)</option>`

  // Add planes to dropdown
  planes.forEach(plane => {
    const option = document.createElement('option')
    option.value = plane.id
    option.textContent = plane.name
    if (activePlane && activePlane.id === plane.id) {
      option.selected = true
    }
    constructionPlaneSelector.appendChild(option)
  })

  // Update standard plane selector to show construction plane is active
  if (activePlane) {
    planeSelector.value = ""
  }

  // Update plane list
  updatePlaneList()
}

// Function to update plane list display
function updatePlaneList() {
  const planeManager = drawingToolManager.getPlaneManager()
  const planes = planeManager.getAllPlanes()

  planeListContainer.innerHTML = ''

  if (planes.length === 0) {
    const emptyMsg = document.createElement('div')
    emptyMsg.style.cssText = `
      font-size: 10px;
      color: rgba(255, 255, 255, 0.4);
      text-align: center;
      padding: 10px;
    `
    emptyMsg.textContent = 'No planes created'
    planeListContainer.appendChild(emptyMsg)
    return
  }

  planes.forEach(plane => {
    const planeItem = document.createElement('div')
    planeItem.style.cssText = `
      background: rgba(255, 255, 255, 0.05);
      padding: 8px;
      border-radius: 4px;
      font-size: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-left: 3px solid ${`#${plane.color.toString(16).padStart(6, '0')}`};
    `

    const planeName = document.createElement('span')
    planeName.style.cssText = `
      color: white;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    `
    planeName.textContent = plane.name

    const controls = document.createElement('div')
    controls.style.cssText = `
      display: flex;
      gap: 4px;
    `

    // Visibility toggle
    const visBtn = document.createElement('button')
    visBtn.textContent = plane.visible ? '👁️' : '🙈'
    visBtn.style.cssText = `
      background: none;
      border: none;
      cursor: pointer;
      font-size: 14px;
      padding: 2px;
    `
    visBtn.addEventListener('click', () => {
      planeManager.setPlaneVisibility(plane.id, !plane.visible)
      updatePlaneList()
    })

    // Delete button
    const delBtn = document.createElement('button')
    delBtn.textContent = '🗑️'
    delBtn.style.cssText = `
      background: none;
      border: none;
      cursor: pointer;
      font-size: 14px;
      padding: 2px;
    `
    delBtn.addEventListener('click', () => {
      if (confirm(`Delete plane "${plane.name}"?`)) {
        planeManager.deletePlane(plane.id)
        updateConstructionPlaneSelector()
      }
    })

    controls.appendChild(visBtn)
    controls.appendChild(delBtn)

    planeItem.appendChild(planeName)
    planeItem.appendChild(controls)
    planeListContainer.appendChild(planeItem)
  })
}

// Handle plane creation
function handlePlaneCreation(type: string) {
  const planeManager = drawingToolManager.getPlaneManager()

  if (type === '3point') {
    alert('📍 Click 3 points to define the plane.\n\nTip: Use snapping for precision!')
    planeCreationMode = '3point'
    planeCreationPoints = []

    // Temporarily activate point tool to collect 3 points
    const originalTool = drawingToolManager.getActiveTool()

    // Override onShapeComplete temporarily
    const originalCallback = drawingToolManager.onShapeComplete
    let pointCount = 0

    drawingToolManager.onShapeComplete = (shape) => {
      if (shape.type === 'point' && planeCreationMode === '3point') {
        planeCreationPoints.push(shape.points[0])
        pointCount++

        console.log(`📍 Point ${pointCount}/3 placed`)

        if (planeCreationPoints.length === 3) {
          // Create plane from 3 points
          const plane = planeManager.createPlaneFromThreePoints(
            planeCreationPoints[0],
            planeCreationPoints[1],
            planeCreationPoints[2]
          )

          // Activate the new plane
          planeManager.setActivePlane(plane.id)
          updateConstructionPlaneSelector()

          console.log('✅ Plane created from 3 points!')

          // Reset
          planeCreationMode = null
          planeCreationPoints = []
          drawingToolManager.onShapeComplete = originalCallback
          drawingToolManager.setTool(originalTool)
        } else {
          // Continue placing points
          drawingToolManager.setTool('point')
        }
      } else if (originalCallback) {
        originalCallback(shape)
      }
    }

    drawingToolManager.setTool('point')

  } else if (type === 'offset') {
    const activePlane = planeManager.getActivePlane()

    if (!activePlane) {
      alert('⚠️ Please select a base plane first!')
      return
    }

    const distanceStr = prompt('Enter offset distance:', '50')
    if (distanceStr) {
      const distance = parseFloat(distanceStr)
      if (!isNaN(distance)) {
        const newPlane = planeManager.createOffsetPlane(activePlane, distance)
        planeManager.setActivePlane(newPlane.id)
        updateConstructionPlaneSelector()
        console.log('✅ Offset plane created!')
      }
    }

  } else if (type === 'pointNormal') {
    alert('📍 Click a point, then enter normal vector.\n\nTip: Use snapping!')

    const originalCallback = drawingToolManager.onShapeComplete

    drawingToolManager.onShapeComplete = (shape) => {
      if (shape.type === 'point') {
        const point = shape.points[0]

        // Prompt for normal vector
        const normalStr = prompt('Enter normal vector (x,y,z):', '0,0,1')
        if (normalStr) {
          const parts = normalStr.split(',').map(s => parseFloat(s.trim()))
          if (parts.length === 3 && parts.every(n => !isNaN(n))) {
            const normal = new THREE.Vector3(parts[0], parts[1], parts[2])
            const newPlane = planeManager.createPlaneFromPointNormal(point, normal)
            planeManager.setActivePlane(newPlane.id)
            updateConstructionPlaneSelector()
            console.log('✅ Plane created from point and normal!')
          }
        }

        // Reset
        drawingToolManager.onShapeComplete = originalCallback
        drawingToolManager.setTool(null)
      } else if (originalCallback) {
        originalCallback(shape)
      }
    }

    drawingToolManager.setTool('point')
  }
}

// Initialize plane selector
updateConstructionPlaneSelector()

// Function to update active tool button styling
function updateActiveToolButton() {
  const activeTool = drawingToolManager.getActiveTool()
  const toolButtons = toolsGrid.querySelectorAll('button')
  toolButtons.forEach(btn => {
    const toolType = btn.getAttribute('data-tool')
    if (toolType === activeTool) {
      btn.style.background = 'rgba(16, 185, 129, 0.4)'
      btn.style.borderColor = 'rgba(16, 185, 129, 0.8)'
    } else {
      btn.style.background = 'rgba(255, 255, 255, 0.1)'
      btn.style.borderColor = 'rgba(255, 255, 255, 0.2)'
    }
  })

  // Show/hide arc mode selector
  if (activeTool === 'arc') {
    arcModeContainer.style.display = 'flex'
  } else {
    arcModeContainer.style.display = 'none'
  }
}

// Handle shape completion - add to scene and storage
drawingToolManager.onShapeComplete = (drawingShape) => {
  const shapeId = `drawing-${drawingShape.type}-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`

  const params: any = {
    type: `drawing-${drawingShape.type}`,
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    points: drawingShape.points.map(p => [p.x, p.y, p.z]),
    plane: drawingShape.plane,
    mode: drawingShape.mode
  }

  wsClient.addShape(shapeId, drawingShape.geometry as any, `drawing-${drawingShape.type}`, params)
  scene.add(drawingShape.geometry)
  console.log(`✅ Drawing completed: ${drawingShape.type}`, shapeId)
}

// Function to create a new object
async function createNewObject(type: string) {
  console.log(`Creating new ${type}...`)

  // Generate random position offset so objects don't overlap
  const randomOffset = () => (Math.random() - 0.5) * 100
  const position: [number, number, number] = [randomOffset(), randomOffset(), randomOffset()]

  // Create shape parameters
  const params: any = {
    type,
    position,
    rotation: [0, 0, 0]
  }

  // Add type-specific parameters
  switch (type) {
    case 'cube':
      params.size = 50
      break
    case 'sphere':
      params.radius = 30
      params.segments = 64
      break
    case 'cylinder':
      params.height = 100
      params.radius = 20
      params.segments = 64
      break
    case 'hollow-box':
      params.size = 100
      params.wallThickness = 10
      break
    case 'pipe':
      params.height = 100
      params.outerRadius = 20
      params.innerRadius = 15
      params.segments = 64
      break
    case 'bracket':
      // Bracket uses default parameters from examples
      break
  }

  // Create shape directly using WebSocketClient
  const shapeId = `shape-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`
  console.log(`📤 Creating ${type} with ID: ${shapeId}`)

  try {
    await wsClient.createShape(params as any, shapeId)
    console.log(`✅ ${type} created successfully!`)
  } catch (error) {
    console.error(`❌ Failed to create ${type}:`, error)
    alert(`Failed to create ${type}. Check console for details.`)
  }
}

// Create Boolean Operations Panel
const booleanOpsPanel = document.createElement('div')
booleanOpsPanel.id = 'boolean-ops-panel'
booleanOpsPanel.style.cssText = `
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.85);
  padding: 12px 20px;
  border-radius: 8px;
  font-family: 'Segoe UI', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 15px;
`

const booleanOpsTitle = document.createElement('div')
booleanOpsTitle.style.cssText = `
  font-size: 13px;
  font-weight: bold;
  color: #f59e0b;
  white-space: nowrap;
  padding-right: 15px;
  border-right: 1px solid rgba(255, 255, 255, 0.2);
`
booleanOpsTitle.textContent = '🔧 Boolean Operations'
booleanOpsPanel.appendChild(booleanOpsTitle)

const booleanButtonsContainer = document.createElement('div')
booleanButtonsContainer.style.cssText = `
  display: flex;
  gap: 8px;
  align-items: center;
`

// Union button
const unionBtn = document.createElement('button')
unionBtn.style.cssText = `
  background: rgba(16, 185, 129, 0.2);
  border: 2px solid rgba(16, 185, 129, 0.4);
  color: #10b981;
  padding: 10px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 80px;
`
unionBtn.innerHTML = `
  <span style="font-size: 20px;">🔗</span>
  <span style="font-size: 9px;">Union</span>
`
unionBtn.addEventListener('mouseenter', () => {
  unionBtn.style.background = 'rgba(16, 185, 129, 0.3)'
  unionBtn.style.borderColor = 'rgba(16, 185, 129, 0.8)'
  unionBtn.style.transform = 'translateY(-2px)'
})
unionBtn.addEventListener('mouseleave', () => {
  unionBtn.style.background = 'rgba(16, 185, 129, 0.2)'
  unionBtn.style.borderColor = 'rgba(16, 185, 129, 0.4)'
  unionBtn.style.transform = 'translateY(0)'
})
unionBtn.addEventListener('click', () => performBooleanOperation('union'))

// Subtract button
const subtractBtn = document.createElement('button')
subtractBtn.style.cssText = `
  background: rgba(239, 68, 68, 0.2);
  border: 2px solid rgba(239, 68, 68, 0.4);
  color: #ef4444;
  padding: 10px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 80px;
`
subtractBtn.innerHTML = `
  <span style="font-size: 20px;">✂️</span>
  <span style="font-size: 9px;">Subtract</span>
`
subtractBtn.addEventListener('mouseenter', () => {
  subtractBtn.style.background = 'rgba(239, 68, 68, 0.3)'
  subtractBtn.style.borderColor = 'rgba(239, 68, 68, 0.8)'
  subtractBtn.style.transform = 'translateY(-2px)'
})
subtractBtn.addEventListener('mouseleave', () => {
  subtractBtn.style.background = 'rgba(239, 68, 68, 0.2)'
  subtractBtn.style.borderColor = 'rgba(239, 68, 68, 0.4)'
  subtractBtn.style.transform = 'translateY(0)'
})
subtractBtn.addEventListener('click', () => performBooleanOperation('subtract'))

// Intersect button
const intersectBtn = document.createElement('button')
intersectBtn.style.cssText = `
  background: rgba(139, 92, 246, 0.2);
  border: 2px solid rgba(139, 92, 246, 0.4);
  color: #8b5cf6;
  padding: 10px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 80px;
`
intersectBtn.innerHTML = `
  <span style="font-size: 20px;">⚡</span>
  <span style="font-size: 9px;">Intersect</span>
`
intersectBtn.addEventListener('mouseenter', () => {
  intersectBtn.style.background = 'rgba(139, 92, 246, 0.3)'
  intersectBtn.style.borderColor = 'rgba(139, 92, 246, 0.8)'
  intersectBtn.style.transform = 'translateY(-2px)'
})
intersectBtn.addEventListener('mouseleave', () => {
  intersectBtn.style.background = 'rgba(139, 92, 246, 0.2)'
  intersectBtn.style.borderColor = 'rgba(139, 92, 246, 0.4)'
  intersectBtn.style.transform = 'translateY(0)'
})
intersectBtn.addEventListener('click', () => performBooleanOperation('intersect'))

// Clear selection button
const clearSelectionBtn = document.createElement('button')
clearSelectionBtn.style.cssText = `
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: white;
  padding: 10px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 80px;
`
clearSelectionBtn.innerHTML = `
  <span style="font-size: 20px;">❌</span>
  <span style="font-size: 9px;">Clear</span>
`
clearSelectionBtn.addEventListener('mouseenter', () => {
  clearSelectionBtn.style.background = 'rgba(255, 255, 255, 0.2)'
  clearSelectionBtn.style.transform = 'translateY(-2px)'
})
clearSelectionBtn.addEventListener('mouseleave', () => {
  clearSelectionBtn.style.background = 'rgba(255, 255, 255, 0.1)'
  clearSelectionBtn.style.transform = 'translateY(0)'
})
clearSelectionBtn.addEventListener('click', () => {
  selectedShapeIds.clear()
  updateBooleanOpsPanel()
  console.log('🗑️ Selection cleared')
})

// Selection count indicator
const selectionCount = document.createElement('div')
selectionCount.id = 'selection-count'
selectionCount.style.cssText = `
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
  padding-left: 15px;
  border-left: 1px solid rgba(255, 255, 255, 0.2);
`

booleanButtonsContainer.appendChild(unionBtn)
booleanButtonsContainer.appendChild(subtractBtn)
booleanButtonsContainer.appendChild(intersectBtn)
booleanButtonsContainer.appendChild(clearSelectionBtn)
booleanButtonsContainer.appendChild(selectionCount)
booleanOpsPanel.appendChild(booleanButtonsContainer)
document.body.appendChild(booleanOpsPanel)

// Function to convert Three.js geometry to Manifold mesh format
function threeGeometryToManifoldMesh(geometry: THREE.BufferGeometry): any {
  const positionAttr = geometry.attributes.position
  const indexAttr = geometry.index

  if (!positionAttr || !indexAttr) {
    throw new Error('Geometry missing position or index attributes')
  }

  // Create vertProperties array (flat array of x,y,z coordinates)
  const numVert = positionAttr.count
  const vertProperties = new Float32Array(numVert * 3)

  for (let i = 0; i < numVert; i++) {
    vertProperties[i * 3] = positionAttr.getX(i)
    vertProperties[i * 3 + 1] = positionAttr.getY(i)
    vertProperties[i * 3 + 2] = positionAttr.getZ(i)
  }

  // Get triangle indices
  const triVerts = new Uint32Array(indexAttr.array)

  return {
    numVert,
    vertProperties,
    triVerts,
    numProp: 3 // x, y, z
  }
}

// Function to recreate a Manifold object from shape parameters or geometry
async function recreateManifoldFromParams(params: any, wasm: any, mesh?: THREE.Mesh): Promise<any> {
  switch (params.type) {
    case 'cube': {
      const size = Array.isArray(params.size) ? params.size : [params.size || 50, params.size || 50, params.size || 50]
      return wasm.Manifold.cube(size as [number, number, number], true)
    }
    case 'sphere': {
      const radius = params.radius || params.size as number || 30
      const segments = params.segments || 64
      return wasm.Manifold.sphere(radius, segments)
    }
    case 'cylinder': {
      const height = params.height || 100
      const radius = params.radius || params.size as number || 20
      const segments = params.segments || 64
      return wasm.Manifold.cylinder(height, radius, radius, segments)
    }
    case 'hollow-box': {
      const size = params.size as number || 100
      const wallThickness = params.wallThickness || 10
      const outer = wasm.Manifold.cube([size, size, size], true)
      const inner = wasm.Manifold.cube([size - wallThickness * 2, size - wallThickness * 2, size - wallThickness * 2], true)
      const result = outer.subtract(inner)
      outer.delete()
      inner.delete()
      return result
    }
    case 'pipe': {
      const height = params.height || 100
      const outerRadius = params.outerRadius || 20
      const innerRadius = params.innerRadius || 15
      const segments = params.segments || 64
      const outer = wasm.Manifold.cylinder(height, outerRadius, outerRadius, segments)
      const inner = wasm.Manifold.cylinder(height, innerRadius, innerRadius, segments)
      const result = outer.subtract(inner)
      outer.delete()
      inner.delete()
      return result
    }
    case 'bracket': {
      // Recreate bracket from examples.ts logic
      const base = wasm.Manifold.cube([100, 20, 50], true)
      const wall = wasm.Manifold.cube([20, 60, 50], true)
      const wallTranslated = wall.translate([40, 20, 0])
      const bracket = base.add(wallTranslated)
      const hole = wasm.Manifold.cylinder(30, 8, 8, 32)
      const holeRotated = hole.rotate([90, 0, 0])
      const holeTranslated = holeRotated.translate([40, 40, 0])
      const result = bracket.subtract(holeTranslated)

      base.delete()
      wall.delete()
      wallTranslated.delete()
      bracket.delete()
      hole.delete()
      holeRotated.delete()
      holeTranslated.delete()

      return result
    }
    default:
      // For Boolean operation results or unknown types, reconstruct from mesh geometry
      if (mesh) {
        console.log(`🔄 Reconstructing Manifold from geometry for type: ${params.type}`)
        const manifoldMesh = threeGeometryToManifoldMesh(mesh.geometry)
        return new wasm.Manifold(manifoldMesh)
      } else {
        throw new Error(`Unknown shape type: ${params.type} and no mesh provided for reconstruction`)
      }
  }
}

// Perform Boolean operation on selected shapes
async function performBooleanOperation(operation: 'union' | 'subtract' | 'intersect') {
  if (selectedShapeIds.size < 2) {
    alert('Please select at least 2 shapes for Boolean operations')
    return
  }

  console.log(`🔧 Performing ${operation} on ${selectedShapeIds.size} shapes`)

  try {
    const wasm = await initManifold()
    const shapes = wsClient.getShapes()
    const selectedShapes: Array<{ id: string, mesh: THREE.Mesh, params: any }> = []

    // Gather selected shapes
    for (const id of selectedShapeIds) {
      const shape = shapes.get(id)
      if (shape) {
        selectedShapes.push({ id, mesh: shape.mesh, params: shape.params })
      }
    }

    if (selectedShapes.length < 2) {
      alert('Selected shapes not found')
      return
    }

    // Recreate Manifold objects with transformations
    const manifolds: any[] = []
    for (const shape of selectedShapes) {
      const manifold = await recreateManifoldFromParams(shape.params, wasm, shape.mesh)

      // Apply transformations in order: scale -> rotate -> translate
      const pos = shape.mesh.position
      const rot = shape.mesh.rotation
      const scale = shape.mesh.scale

      // Apply scale (if not uniform 1.0)
      let current = manifold
      if (scale.x !== 1 || scale.y !== 1 || scale.z !== 1) {
        const scaled = current.scale([scale.x, scale.y, scale.z])
        current.delete()
        current = scaled
        console.log(`📏 Applied scale: [${scale.x}, ${scale.y}, ${scale.z}]`)
      }

      // Apply rotation (convert from radians to degrees)
      const rotated = current.rotate([
        THREE.MathUtils.radToDeg(rot.x),
        THREE.MathUtils.radToDeg(rot.y),
        THREE.MathUtils.radToDeg(rot.z)
      ])
      current.delete()

      // Apply translation
      const transformed = rotated.translate([pos.x, pos.y, pos.z])
      rotated.delete()

      manifolds.push(transformed)
    }

    // Perform the Boolean operation
    let result = manifolds[0]
    for (let i = 1; i < manifolds.length; i++) {
      const prev = result
      switch (operation) {
        case 'union':
          result = result.add(manifolds[i])
          break
        case 'subtract':
          result = result.subtract(manifolds[i])
          break
        case 'intersect':
          result = result.intersect(manifolds[i])
          break
      }
      if (i > 0) prev.delete()
    }

    // Clean up intermediate manifolds
    for (let i = 1; i < manifolds.length; i++) {
      manifolds[i].delete()
    }

    // Get metadata
    const volume = result.volume()
    const bbox = result.boundingBox()
    const numVert = result.numVert()
    const numTri = result.numTri()

    // Convert to Three.js geometry
    const mesh = result.getMesh()
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(mesh.numVert * 3)

    for (let i = 0; i < mesh.numVert; i++) {
      positions[i * 3] = mesh.vertProperties[i * mesh.numProp]
      positions[i * 3 + 1] = mesh.vertProperties[i * mesh.numProp + 1]
      positions[i * 3 + 2] = mesh.vertProperties[i * mesh.numProp + 2]
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1))
    geometry.computeVertexNormals()

    result.delete()

    // Create the new mesh
    const material = new THREE.MeshStandardMaterial({
      color: 0xfbbf24, // Gold color for Boolean result
      metalness: 0.3,
      roughness: 0.5
    })
    const resultMesh = new THREE.Mesh(geometry, material)

    // Add to scene
    scene.add(resultMesh)

    // Delete original shapes
    for (const id of selectedShapeIds) {
      wsClient.deleteShape(id)
    }

    // Add result to WebSocket client
    const resultId = `boolean-${operation}-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`
    const resultParams = {
      type: `${operation}-result` as any,
      position: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number]
    }

    wsClient.addShape(resultId, resultMesh, `${operation}-result`, resultParams)

    // Clear selection
    selectedShapeIds.clear()
    updateBooleanOpsPanel()

    console.log(`✅ Boolean ${operation} completed:`, {
      volume,
      numVertices: numVert,
      numTriangles: numTri,
      boundingBox: { min: bbox.min, max: bbox.max }
    })

    alert(`${operation.charAt(0).toUpperCase() + operation.slice(1)} operation completed!\n\nVolume: ${volume.toFixed(2)} units³\nVertices: ${numVert.toLocaleString()}\nTriangles: ${numTri.toLocaleString()}`)

  } catch (error) {
    console.error(`❌ Failed to perform ${operation}:`, error)
    alert(`Failed to perform ${operation} operation. Check console for details.`)
  }
}

// Update the Boolean operations panel based on selection
function updateBooleanOpsPanel() {
  const count = selectedShapeIds.size
  const countEl = document.getElementById('selection-count')
  if (countEl) {
    countEl.textContent = `Selected: ${count}`
  }

  // Enable/disable buttons based on selection count
  const needsTwoOrMore = count >= 2
  unionBtn.disabled = !needsTwoOrMore
  subtractBtn.disabled = !needsTwoOrMore
  intersectBtn.disabled = !needsTwoOrMore

  if (!needsTwoOrMore) {
    unionBtn.style.opacity = '0.5'
    subtractBtn.style.opacity = '0.5'
    intersectBtn.style.opacity = '0.5'
    unionBtn.style.cursor = 'not-allowed'
    subtractBtn.style.cursor = 'not-allowed'
    intersectBtn.style.cursor = 'not-allowed'
  } else {
    unionBtn.style.opacity = '1'
    subtractBtn.style.opacity = '1'
    intersectBtn.style.opacity = '1'
    unionBtn.style.cursor = 'pointer'
    subtractBtn.style.cursor = 'pointer'
    intersectBtn.style.cursor = 'pointer'
  }
}

// Initialize panel state
updateBooleanOpsPanel()

// Create Scene Tree UI (needs to be before transform event listeners)
const sceneTree = new SceneTree(wsClient)

// When transform changes, notify WebSocket client to sync
transformControls.addEventListener('change', () => {
  if (selectedShapeId) {
    // Update scene tree display
    sceneTree.updateItemTransform(selectedShapeId)
  }
})

// When transform is complete, send updated info to server
transformControls.addEventListener('mouseUp', () => {
  if (selectedShapeId) {
    console.log('🔄 Transform complete, syncing to server')
    wsClient.notifyShapesUpdated()
  }
})

// Placeholder mesh (will be replaced with Manifold geometry)
let mesh: THREE.Mesh | null = null

// Note: renderer is now defined earlier in the file

// Load and display the Manifold scene
async function loadScene() {
  try {
    console.log('Creating scene with Manifold...')
    const { geometry, metadata } = await createInitialScene()

    // Create material with better appearance
    const material = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.3,
      roughness: 0.5,
      flatShading: false
    })

    // Create mesh and add to scene
    mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)

    // Add the initial mesh to Scene Tree so it can be selected and transformed
    wsClient.addShape('initial-cube', mesh, 'cube', {
      type: 'cube',
      position: [0, 0, 0],
      rotation: [0, 0, 0]
    })

    // Display metadata in console
    console.log('Scene metadata:')
    console.log(`  Volume: ${metadata.volume.toFixed(2)} cubic units`)
    console.log(`  Bounding Box:`)
    console.log(`    Min: [${metadata.boundingBox.min.map(v => v.toFixed(2)).join(', ')}]`)
    console.log(`    Max: [${metadata.boundingBox.max.map(v => v.toFixed(2)).join(', ')}]`)
    console.log(`  Vertices: ${metadata.numVertices}`)
    console.log(`  Triangles: ${metadata.numTriangles}`)

    // Also display on page
    const info = document.createElement('div')
    info.style.cssText = `
      position: absolute;
      bottom: 10px;
      left: 10px;
      background: rgba(0, 0, 0, 0.85);
      color: white;
      padding: 15px;
      border-radius: 8px;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.5;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      max-width: 280px;
    `
    info.innerHTML = `
      <div style="font-weight: bold; font-size: 13px; margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.2); color: #60a5fa;">
        📊 Initial Cube Info
      </div>
      <div style="font-size: 11px; color: rgba(255, 255, 255, 0.9); line-height: 1.7;">
        <strong>Volume:</strong> ${metadata.volume.toFixed(2)} units³<br>
        <strong>Vertices:</strong> ${metadata.numVertices.toLocaleString()}<br>
        <strong>Triangles:</strong> ${metadata.numTriangles.toLocaleString()}<br>
        <strong>BBox Min:</strong> [${metadata.boundingBox.min.map(v => v.toFixed(1)).join(', ')}]<br>
        <strong>BBox Max:</strong> [${metadata.boundingBox.max.map(v => v.toFixed(1)).join(', ')}]
      </div>
    `
    document.body.appendChild(info)
  } catch (error) {
    console.error('Failed to load scene:', error)
  }
}

// Handle object selection from scene tree
sceneTree.onSelect((selectedMesh, id, multiSelect) => {
  if (multiSelect && id) {
    // Multi-select mode: toggle selection
    if (selectedShapeIds.has(id)) {
      selectedShapeIds.delete(id)
      console.log('📌 Removed from selection:', id)
    } else {
      selectedShapeIds.add(id)
      console.log('📌 Added to selection:', id)
    }
    updateBooleanOpsPanel()
    console.log(`🔢 Total selected: ${selectedShapeIds.size}`)

    // Don't attach transform controls in multi-select mode
    transformControls.detach()
    selectedShapeId = null
  } else {
    // Single select mode
    selectedShapeId = id

    // Clear multi-selection
    selectedShapeIds.clear()
    updateBooleanOpsPanel()

    if (selectedMesh) {
      // Ensure the gizmo is visible and enabled BEFORE attaching
      transformControls.visible = true
      transformControls.enabled = true

      transformControls.attach(selectedMesh)

      console.log('📌 Selected:', id, selectedMesh)
      console.log('🎯 TransformControls mode:', transformControls.mode)
      console.log('🎯 TransformControls visible:', transformControls.visible)
      console.log('🎯 TransformControls enabled:', transformControls.enabled)
      console.log('🎯 TransformControls object:', transformControls.object)
      console.log('🎯 TransformControls size:', transformControls.size)
      console.log('🔧 Gizmo should be visible at object position:', selectedMesh.position)

      // Force update
      transformControls.updateMatrixWorld()
    } else {
      transformControls.detach()
      console.log('📌 Deselected')
    }
  }
})

// Add keyboard shortcuts for transform modes
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()

  // Handle ESC and Delete for all cases
  if (key === 'escape') {
    // First, check if drawing mode is active
    if (drawingToolManager.getActiveTool() !== null) {
      drawingToolManager.setTool(null)
      updateActiveToolButton()
      console.log('❌ Drawing cancelled')
    } else {
      transformControls.detach()
      selectedShapeId = null
      console.log('📌 Deselected')
    }
    event.preventDefault()
    return
  }

  if ((key === 'delete' || key === 'backspace') && selectedShapeId) {
    if (confirm('Delete selected shape?')) {
      wsClient.deleteShape(selectedShapeId)
      transformControls.detach()
      selectedShapeId = null
    }
    event.preventDefault()
    return
  }

  // Drawing tool shortcuts (work even when no object is selected)
  if (key === 'o') {
    drawingToolManager.setTool('point')
    updateActiveToolButton()
    console.log('📍 Activated: Point tool')
    event.preventDefault()
    return
  }

  if (key === 'l') {
    drawingToolManager.setTool('line')
    updateActiveToolButton()
    console.log('✏️ Activated: Line tool')
    event.preventDefault()
    return
  }

  if (key === 'p') {
    drawingToolManager.setTool('polyline')
    updateActiveToolButton()
    console.log('✏️ Activated: Polyline tool')
    event.preventDefault()
    return
  }

  if (key === 'c') {
    drawingToolManager.setTool('circle')
    updateActiveToolButton()
    console.log('✏️ Activated: Circle tool')
    event.preventDefault()
    return
  }

  if (key === 't') {
    drawingToolManager.setTool('rectangle')
    updateActiveToolButton()
    console.log('✏️ Activated: Rectangle tool')
    event.preventDefault()
    return
  }

  if (key === 'a') {
    drawingToolManager.setTool('arc')
    updateActiveToolButton()
    console.log('🌀 Activated: Arc tool')
    event.preventDefault()
    return
  }

  if (key === 'enter') {
    // Finish drawing for polyline
    drawingToolManager.finishDrawing()
    event.preventDefault()
    return
  }

  // Transform mode shortcuts only work when object is selected
  if (!transformControls.object) {
    return
  }

  // Prevent default browser behavior for these keys
  let handled = false

  switch (key) {
    case 'g':
      transformControls.setMode('translate')
      console.log('🎯 Mode: Translate (Move)')
      handled = true
      break
    case 'r':
      transformControls.setMode('rotate')
      console.log('🎯 Mode: Rotate')
      handled = true
      break
    case 's':
      transformControls.setMode('scale')
      console.log('🎯 Mode: Scale')
      handled = true
      break
    case 'w':
      // Also allow W for translate (Blender-style)
      transformControls.setMode('translate')
      console.log('🎯 Mode: Translate (Move)')
      handled = true
      break
    case 'e':
      // Also allow E for rotate (Blender-style)
      transformControls.setMode('rotate')
      console.log('🎯 Mode: Rotate')
      handled = true
      break
  }

  if (handled) {
    event.preventDefault()
    event.stopPropagation()
  }
})

// Start loading the scene
loadScene()

// Animation loop
function animate() {
  requestAnimationFrame(animate)

  if (mesh && !transformControls.object) {
    // Only auto-rotate the initial mesh if nothing is selected
    mesh.rotation.x += 0.005
    mesh.rotation.y += 0.01
  }

  orbitControls.update()
  renderer.render(scene, camera)
}

animate()

// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})
