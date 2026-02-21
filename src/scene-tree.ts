/**
 * Scene Tree UI Component
 * Displays all objects in the scene and allows selection
 */

import * as THREE from 'three'
import type { WebSocketClient } from './websocket-client'

export class SceneTree {
  private container: HTMLDivElement
  private wsClient: WebSocketClient
  private onSelectCallback?: (mesh: THREE.Mesh | null, id: string | null, multiSelect: boolean) => void
  private draggedItemId: string | null = null
  private draggedItemMesh: THREE.Mesh | null = null

  constructor(wsClient: WebSocketClient) {
    this.wsClient = wsClient
    this.container = this.createContainer()
    document.body.appendChild(this.container)

    // Update tree when shapes change
    wsClient.setOnShapesChanged(() => this.updateTree())
    this.updateTree()
  }

  private createContainer(): HTMLDivElement {
    const container = document.createElement('div')
    container.id = 'scene-tree'
    container.style.cssText = `
      position: absolute;
      top: 80px;
      left: 10px;
      width: 280px;
      max-height: calc(100vh - 100px);
      overflow-y: auto;
      background: rgba(0, 0, 0, 0.85);
      color: white;
      padding: 15px;
      border-radius: 8px;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 13px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      z-index: 1000;
    `

    const header = document.createElement('div')
    header.style.cssText = `
      font-weight: bold;
      font-size: 14px;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.2);
      display: flex;
      justify-content: space-between;
      align-items: center;
    `
    header.innerHTML = `
      <span>🗂️ Scene Tree</span>
      <button id="clear-all-btn" style="
        background: #ef4444;
        border: none;
        color: white;
        padding: 4px 10px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
      ">Clear All</button>
    `
    container.appendChild(header)

    // Add clear all handler
    setTimeout(() => {
      const clearBtn = document.getElementById('clear-all-btn')
      if (clearBtn) {
        clearBtn.onclick = () => {
          if (confirm('Clear all shapes from scene?')) {
            this.wsClient.clearShapes()
            if (this.onSelectCallback) {
              this.onSelectCallback(null, null, false)
            }
          }
        }
      }
    }, 0)

    // Add drop zone for scene root (to clear parent)
    const sceneRootDropZone = document.createElement('div')
    sceneRootDropZone.style.cssText = `
      background: rgba(16, 185, 129, 0.1);
      border: 2px dashed rgba(16, 185, 129, 0.3);
      border-radius: 6px;
      padding: 10px;
      margin-bottom: 10px;
      text-align: center;
      font-size: 11px;
      color: rgba(16, 185, 129, 0.8);
      transition: all 0.2s;
    `
    sceneRootDropZone.textContent = '🌍 Scene Root (Drop here to clear parent)'

    // Drag and drop handlers for scene root drop zone
    sceneRootDropZone.addEventListener('dragover', (e) => {
      e.preventDefault()
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move'
      }
      sceneRootDropZone.style.background = 'rgba(16, 185, 129, 0.3)'
      sceneRootDropZone.style.borderColor = 'rgba(16, 185, 129, 0.8)'
    })

    sceneRootDropZone.addEventListener('dragleave', () => {
      sceneRootDropZone.style.background = 'rgba(16, 185, 129, 0.1)'
      sceneRootDropZone.style.borderColor = 'rgba(16, 185, 129, 0.3)'
    })

    sceneRootDropZone.addEventListener('drop', (e) => {
      e.preventDefault()
      e.stopPropagation()

      sceneRootDropZone.style.background = 'rgba(16, 185, 129, 0.1)'
      sceneRootDropZone.style.borderColor = 'rgba(16, 185, 129, 0.3)'

      if (!this.draggedItemMesh) {
        return
      }

      // Traverse up to find the actual Scene object
      let current: THREE.Object3D | null = this.draggedItemMesh
      while (current && !(current instanceof THREE.Scene)) {
        current = current.parent
      }

      if (current instanceof THREE.Scene) {
        this.draggedItemMesh.removeFromParent()
        current.add(this.draggedItemMesh)
        console.log('✅ Moved to scene root (parent cleared)')
        this.updateTree()
      }
    })

    container.appendChild(sceneRootDropZone)

    const list = document.createElement('div')
    list.id = 'scene-tree-list'
    list.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 6px;
    `
    container.appendChild(list)

    return container
  }

  public updateTree(): void {
    const list = document.getElementById('scene-tree-list')
    if (!list) return

    list.innerHTML = ''

    const shapes = this.wsClient.getShapes()

    if (shapes.size === 0) {
      const emptyMsg = document.createElement('div')
      emptyMsg.style.cssText = `
        color: rgba(255, 255, 255, 0.5);
        font-style: italic;
        text-align: center;
        padding: 20px 0;
      `
      emptyMsg.textContent = 'No shapes in scene'
      list.appendChild(emptyMsg)
      return
    }

    // Build hierarchy: separate root objects from children
    const rootObjects: Array<{ id: string, mesh: THREE.Mesh, type: string, params: any }> = []
    const childObjects = new Map<THREE.Object3D, Array<{ id: string, mesh: THREE.Mesh, type: string, params: any }>>()

    shapes.forEach(({ mesh, type, params }, id) => {
      if (!mesh.parent || mesh.parent instanceof THREE.Scene) {
        rootObjects.push({ id, mesh, type, params })
      } else {
        if (!childObjects.has(mesh.parent)) {
          childObjects.set(mesh.parent, [])
        }
        childObjects.get(mesh.parent)!.push({ id, mesh, type, params })
      }
    })

    // Render root objects and their children recursively
    const renderObject = (obj: { id: string, mesh: THREE.Mesh, type: string, params: any }, depth: number = 0) => {
      const item = this.createTreeItem(obj.id, obj.mesh, obj.type, obj.params, depth)
      list.appendChild(item)

      // Render children
      const children = childObjects.get(obj.mesh)
      if (children) {
        children.forEach(child => renderObject(child, depth + 1))
      }
    }

    rootObjects.forEach(obj => renderObject(obj, 0))
  }

  private createTreeItem(id: string, mesh: THREE.Mesh, type: string, params: any, depth: number = 0): HTMLDivElement {
    const item = document.createElement('div')
    item.className = 'tree-item'
    const indentation = depth * 15 // 15px per level
    item.style.cssText = `
      background: rgba(255, 255, 255, 0.08);
      border-radius: 6px;
      padding: 10px;
      margin-left: ${indentation}px;
      cursor: pointer;
      transition: all 0.2s;
      border: 2px solid transparent;
      ${depth > 0 ? 'border-left: 3px solid rgba(168, 85, 247, 0.4);' : ''}
    `

    const typeEmoji: { [key: string]: string } = {
      'cube': '◼️',
      'sphere': '⚪',
      'cylinder': '🛢️',
      'hollow-box': '📦',
      'pipe': '🔧',
      'bracket': '🔩',
      'drawing-point': '•',
      'drawing-line': '📏',
      'drawing-polyline': '〰️',
      'drawing-circle': '⭕',
      'drawing-rectangle': '⬜',
      'plane-3point': '📐',
      'plane-offset': '⫽',
      'plane-pointNormal': '⊥',
      'plane-standard': '📏'
    }

    const pos = mesh.position
    const rot = mesh.rotation

    item.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 6px;">
        <div style="font-weight: 600; color: #60a5fa;">
          ${typeEmoji[type] || '🔷'} ${type.charAt(0).toUpperCase() + type.slice(1)}
        </div>
        <div style="display: flex; gap: 4px;">
          <button class="visibility-btn" data-visible="${mesh.visible}" style="
            background: transparent;
            border: 1px solid rgba(96, 165, 250, 0.5);
            color: #60a5fa;
            padding: 2px 6px;
            border-radius: 3px;
            cursor: pointer;
            font-size: 10px;
            font-weight: 600;
          ">${mesh.visible ? '👁️' : '🙈'}</button>
          <button class="parent-btn" style="
            background: transparent;
            border: 1px solid rgba(168, 85, 247, 0.5);
            color: #a855f7;
            padding: 2px 6px;
            border-radius: 3px;
            cursor: pointer;
            font-size: 10px;
            font-weight: 600;
          ">🔗</button>
          <button class="delete-btn" style="
            background: transparent;
            border: 1px solid rgba(239, 68, 68, 0.5);
            color: #ef4444;
            padding: 2px 6px;
            border-radius: 3px;
            cursor: pointer;
            font-size: 10px;
            font-weight: 600;
          ">🗑️</button>
        </div>
      </div>
      <div style="font-size: 11px; color: rgba(255, 255, 255, 0.6); font-family: 'Courier New', monospace;">
        ID: ${id.substring(0, 8)}...
      </div>
      <div class="parent-info" style="font-size: 10px; color: rgba(168, 85, 247, 0.8); margin-top: 2px;">
        ${mesh.parent && !(mesh.parent instanceof THREE.Scene) ? '🔗 Child of: ' + (mesh.parent.name || 'parent') : ''}
      </div>
      <div style="font-size: 11px; color: rgba(255, 255, 255, 0.7); margin-top: 4px; line-height: 1.4;">
        📍 Pos: [${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}]<br>
        🔄 Rot: [${THREE.MathUtils.radToDeg(rot.x).toFixed(0)}°, ${THREE.MathUtils.radToDeg(rot.y).toFixed(0)}°, ${THREE.MathUtils.radToDeg(rot.z).toFixed(0)}°]
      </div>
    `

    // Click to select
    item.addEventListener('click', (e) => {
      // Don't select if clicking delete button
      if ((e.target as HTMLElement).classList.contains('delete-btn')) {
        return
      }

      // Check if Ctrl (Windows/Linux) or Cmd (Mac) is pressed for multi-select
      const multiSelect = e.ctrlKey || e.metaKey

      if (!multiSelect) {
        // Remove previous selection
        const allItems = document.querySelectorAll('.tree-item')
        allItems.forEach(i => {
          ;(i as HTMLElement).style.borderColor = 'transparent'
          ;(i as HTMLElement).style.background = 'rgba(255, 255, 255, 0.08)'
        })
      }

      // Toggle highlight if multi-selecting
      if (multiSelect) {
        const isSelected = item.style.borderColor === 'rgb(96, 165, 250)' || item.style.borderColor === '#60a5fa'
        if (isSelected) {
          item.style.borderColor = 'transparent'
          item.style.background = 'rgba(255, 255, 255, 0.08)'
        } else {
          item.style.borderColor = '#60a5fa'
          item.style.background = 'rgba(96, 165, 250, 0.15)'
        }
      } else {
        // Highlight this item
        item.style.borderColor = '#60a5fa'
        item.style.background = 'rgba(96, 165, 250, 0.15)'
      }

      // Notify callback
      if (this.onSelectCallback) {
        this.onSelectCallback(mesh, id, multiSelect)
      }
    })

    // Visibility toggle button
    const visibilityBtn = item.querySelector('.visibility-btn')
    if (visibilityBtn) {
      visibilityBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        mesh.visible = !mesh.visible
        ;(visibilityBtn as HTMLButtonElement).textContent = mesh.visible ? '👁️' : '🙈'
        ;(visibilityBtn as HTMLButtonElement).setAttribute('data-visible', mesh.visible.toString())
        console.log(`${type} visibility: ${mesh.visible}`)
      })
    }

    // Parent button - set parent relationship
    const parentBtn = item.querySelector('.parent-btn')
    if (parentBtn) {
      parentBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        this.showParentSelector(id, mesh)
      })
    }

    // Delete button
    const deleteBtn = item.querySelector('.delete-btn')
    if (deleteBtn) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        if (confirm(`Delete ${type}?`)) {
          this.wsClient.deleteShape(id)
          if (this.onSelectCallback) {
            this.onSelectCallback(null, null, false)
          }
        }
      })
    }

    // Drag and Drop functionality for parent assignment
    item.draggable = true

    item.addEventListener('dragstart', (e) => {
      this.draggedItemId = id
      this.draggedItemMesh = mesh
      item.style.opacity = '0.5'
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', id)
      }
      console.log(`🎯 Started dragging: ${type} (${id.substring(0, 8)}...)`)
    })

    item.addEventListener('dragover', (e) => {
      // Don't allow dropping on self
      if (this.draggedItemId === id) {
        return
      }

      e.preventDefault()
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move'
      }

      // Visual feedback - highlight as potential drop target
      item.style.borderColor = '#a855f7'
      item.style.background = 'rgba(168, 85, 247, 0.2)'
    })

    item.addEventListener('dragleave', (e) => {
      // Remove highlight when leaving
      const isSelected = item.style.borderColor === 'rgb(96, 165, 250)' || item.style.borderColor === '#60a5fa'
      if (!isSelected) {
        item.style.borderColor = 'transparent'
        item.style.background = 'rgba(255, 255, 255, 0.08)'
      }
    })

    item.addEventListener('drop', (e) => {
      e.preventDefault()
      e.stopPropagation()

      // Reset visual feedback
      const isSelected = item.style.borderColor === 'rgb(96, 165, 250)' || item.style.borderColor === '#60a5fa'
      if (!isSelected) {
        item.style.borderColor = 'transparent'
        item.style.background = 'rgba(255, 255, 255, 0.08)'
      }

      if (!this.draggedItemId || !this.draggedItemMesh || this.draggedItemId === id) {
        return
      }

      // Check for circular dependency
      let current = mesh.parent
      while (current && !(current instanceof THREE.Scene)) {
        if (current === this.draggedItemMesh) {
          alert('Cannot set parent: This would create a circular dependency!')
          console.log('❌ Circular dependency prevented')
          return
        }
        current = current.parent
      }

      // Set new parent
      this.draggedItemMesh.removeFromParent()
      mesh.add(this.draggedItemMesh)
      console.log(`✅ Set parent: ${type} (${id.substring(0, 8)}...) is now parent of dragged object`)

      // Update the tree to reflect the new hierarchy
      this.updateTree()
    })

    item.addEventListener('dragend', (e) => {
      // Reset opacity
      item.style.opacity = '1'

      // Clear dragged item reference
      this.draggedItemId = null
      this.draggedItemMesh = null
      console.log('🏁 Drag ended')
    })

    // Hover effects
    item.addEventListener('mouseenter', () => {
      if (item.style.borderColor !== 'rgb(96, 165, 250)') {
        item.style.background = 'rgba(255, 255, 255, 0.12)'
      }
    })

    item.addEventListener('mouseleave', () => {
      if (item.style.borderColor !== 'rgb(96, 165, 250)') {
        item.style.background = 'rgba(255, 255, 255, 0.08)'
      }
    })

    return item
  }

  /**
   * Set callback for when an object is selected
   */
  public onSelect(callback: (mesh: THREE.Mesh | null, id: string | null, multiSelect: boolean) => void): void {
    this.onSelectCallback = callback
  }

  /**
   * Show parent selector dialog
   */
  private showParentSelector(childId: string, childMesh: THREE.Mesh): void {
    const shapes = this.wsClient.getShapes()

    // Create modal overlay
    const overlay = document.createElement('div')
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 10000;
    `

    const dialog = document.createElement('div')
    dialog.style.cssText = `
      background: rgba(20, 20, 20, 0.95);
      border: 2px solid rgba(168, 85, 247, 0.5);
      border-radius: 12px;
      padding: 20px;
      max-width: 400px;
      width: 90%;
      max-height: 80vh;
      overflow-y: auto;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
    `

    const title = document.createElement('h3')
    title.style.cssText = `
      color: #a855f7;
      margin: 0 0 15px 0;
      font-size: 16px;
      font-weight: bold;
    `
    title.textContent = '🔗 Set Parent Object'
    dialog.appendChild(title)

    const description = document.createElement('p')
    description.style.cssText = `
      color: rgba(255, 255, 255, 0.7);
      font-size: 12px;
      margin: 0 0 15px 0;
    `
    description.textContent = 'Select a parent object or clear the parent relationship:'
    dialog.appendChild(description)

    // Add "No Parent" option
    const noneBtn = document.createElement('button')
    noneBtn.style.cssText = `
      width: 100%;
      background: rgba(239, 68, 68, 0.2);
      border: 1px solid rgba(239, 68, 68, 0.5);
      color: #ef4444;
      padding: 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      margin-bottom: 10px;
      transition: all 0.2s;
    `
    noneBtn.textContent = '❌ Clear Parent (Move to Scene Root)'
    noneBtn.addEventListener('mouseenter', () => {
      noneBtn.style.background = 'rgba(239, 68, 68, 0.3)'
    })
    noneBtn.addEventListener('mouseleave', () => {
      noneBtn.style.background = 'rgba(239, 68, 68, 0.2)'
    })
    noneBtn.addEventListener('click', () => {
      // Traverse up to find the actual Scene object
      let current: THREE.Object3D | null = childMesh
      while (current && !(current instanceof THREE.Scene)) {
        current = current.parent
      }

      if (current instanceof THREE.Scene) {
        childMesh.removeFromParent()
        current.add(childMesh)
        console.log('Cleared parent, moved to scene root')
        this.updateTree()
        document.body.removeChild(overlay)
      }
    })
    dialog.appendChild(noneBtn)

    // Add separator
    const separator = document.createElement('div')
    separator.style.cssText = `
      height: 1px;
      background: rgba(255, 255, 255, 0.2);
      margin: 10px 0;
    `
    dialog.appendChild(separator)

    // Add parent options
    shapes.forEach(({ mesh, type }, id) => {
      // Don't show self as option
      if (id === childId) return

      const btn = document.createElement('button')
      btn.style.cssText = `
        width: 100%;
        background: rgba(168, 85, 247, 0.1);
        border: 1px solid rgba(168, 85, 247, 0.3);
        color: white;
        padding: 10px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        margin-bottom: 6px;
        text-align: left;
        transition: all 0.2s;
      `

      const typeEmoji: { [key: string]: string } = {
        'cube': '◼️',
        'sphere': '⚪',
        'cylinder': '🛢️',
        'hollow-box': '📦',
        'pipe': '🔧',
        'bracket': '🔩'
      }

      btn.innerHTML = `
        <div style="font-weight: 600;">${typeEmoji[type] || '🔷'} ${type.charAt(0).toUpperCase() + type.slice(1)}</div>
        <div style="font-size: 10px; color: rgba(255, 255, 255, 0.5); font-family: monospace;">ID: ${id.substring(0, 8)}...</div>
      `

      btn.addEventListener('mouseenter', () => {
        btn.style.background = 'rgba(168, 85, 247, 0.25)'
        btn.style.borderColor = 'rgba(168, 85, 247, 0.6)'
      })

      btn.addEventListener('mouseleave', () => {
        btn.style.background = 'rgba(168, 85, 247, 0.1)'
        btn.style.borderColor = 'rgba(168, 85, 247, 0.3)'
      })

      btn.addEventListener('click', () => {
        // Check for circular dependency
        let current = mesh.parent
        while (current && !(current instanceof THREE.Scene)) {
          if (current === childMesh) {
            alert('Cannot set parent: This would create a circular dependency!')
            return
          }
          current = current.parent
        }

        // Set new parent
        childMesh.removeFromParent()
        mesh.add(childMesh)
        console.log(`Set parent: ${type} (${id}) is now parent of child`)
        this.updateTree()
        document.body.removeChild(overlay)
      })

      dialog.appendChild(btn)
    })

    // Cancel button
    const cancelBtn = document.createElement('button')
    cancelBtn.style.cssText = `
      width: 100%;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.3);
      color: white;
      padding: 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      margin-top: 10px;
      transition: all 0.2s;
    `
    cancelBtn.textContent = 'Cancel'
    cancelBtn.addEventListener('mouseenter', () => {
      cancelBtn.style.background = 'rgba(255, 255, 255, 0.15)'
    })
    cancelBtn.addEventListener('mouseleave', () => {
      cancelBtn.style.background = 'rgba(255, 255, 255, 0.1)'
    })
    cancelBtn.addEventListener('click', () => {
      document.body.removeChild(overlay)
    })
    dialog.appendChild(cancelBtn)

    overlay.appendChild(dialog)
    document.body.appendChild(overlay)

    // Close on overlay click
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        document.body.removeChild(overlay)
      }
    })
  }

  /**
   * Update a specific item's transform display
   */
  public updateItemTransform(id: string): void {
    const shapes = this.wsClient.getShapes()
    const shape = shapes.get(id)
    if (!shape) return

    // Find the tree item and update its transform display
    const items = document.querySelectorAll('.tree-item')
    let targetItem: Element | null = null

    items.forEach(item => {
      const idText = item.querySelector('div:nth-child(2)')?.textContent
      if (idText?.includes(id.substring(0, 8))) {
        targetItem = item
      }
    })

    if (targetItem) {
      const mesh = shape.mesh
      const pos = mesh.position
      const rot = mesh.rotation

      const transformDiv = targetItem.querySelector('div:nth-child(4)') as HTMLElement
      if (transformDiv) {
        transformDiv.innerHTML = `
          📍 Pos: [${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}]<br>
          🔄 Rot: [${THREE.MathUtils.radToDeg(rot.x).toFixed(0)}°, ${THREE.MathUtils.radToDeg(rot.y).toFixed(0)}°, ${THREE.MathUtils.radToDeg(rot.z).toFixed(0)}°]
        `
      }
    }
  }
}
