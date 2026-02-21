/**
 * Coordinate Input Dialog for Web CAD
 * Provides precise coordinate entry for point placement
 */

import * as THREE from 'three'

export class CoordinateInputDialog {
  private dialog: HTMLDialogElement | null = null
  private xInput: HTMLInputElement | null = null
  private yInput: HTMLInputElement | null = null
  private zInput: HTMLInputElement | null = null
  private resolveCallback: ((value: THREE.Vector3 | null) => void) | null = null

  constructor() {
    this.createDialog()
  }

  /**
   * Create the modal dialog UI
   */
  private createDialog() {
    // Create dialog element
    this.dialog = document.createElement('dialog')
    this.dialog.style.cssText = `
      padding: 0;
      border: none;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
      background: rgba(26, 26, 26, 0.98);
      color: white;
      font-family: 'Segoe UI', system-ui, sans-serif;
      backdrop-filter: blur(10px);
      min-width: 320px;
    `

    // Dialog content
    const content = document.createElement('div')
    content.style.cssText = `
      padding: 24px;
    `

    // Title
    const title = document.createElement('h3')
    title.textContent = '📍 Enter Coordinates'
    title.style.cssText = `
      margin: 0 0 20px 0;
      font-size: 18px;
      font-weight: 600;
      color: #60a5fa;
    `
    content.appendChild(title)

    // Input container
    const inputContainer = document.createElement('div')
    inputContainer.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
    `

    // Create X, Y, Z inputs
    this.xInput = this.createCoordinateInput('X', '#ef4444')
    this.yInput = this.createCoordinateInput('Y', '#10b981')
    this.zInput = this.createCoordinateInput('Z', '#3b82f6')

    inputContainer.appendChild(this.createInputRow('X', this.xInput, '#ef4444'))
    inputContainer.appendChild(this.createInputRow('Y', this.yInput, '#10b981'))
    inputContainer.appendChild(this.createInputRow('Z', this.zInput, '#3b82f6'))

    content.appendChild(inputContainer)

    // Buttons
    const buttonContainer = document.createElement('div')
    buttonContainer.style.cssText = `
      display: flex;
      gap: 10px;
      justify-content: flex-end;
    `

    const okButton = document.createElement('button')
    okButton.textContent = 'OK'
    okButton.style.cssText = `
      background: #3b82f6;
      color: white;
      border: none;
      padding: 10px 24px;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    `
    okButton.addEventListener('mouseenter', () => {
      okButton.style.background = '#2563eb'
    })
    okButton.addEventListener('mouseleave', () => {
      okButton.style.background = '#3b82f6'
    })
    okButton.addEventListener('click', () => this.handleOK())

    const cancelButton = document.createElement('button')
    cancelButton.textContent = 'Cancel'
    cancelButton.style.cssText = `
      background: rgba(255, 255, 255, 0.1);
      color: white;
      border: 1px solid rgba(255, 255, 255, 0.2);
      padding: 10px 24px;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    `
    cancelButton.addEventListener('mouseenter', () => {
      cancelButton.style.background = 'rgba(255, 255, 255, 0.15)'
    })
    cancelButton.addEventListener('mouseleave', () => {
      cancelButton.style.background = 'rgba(255, 255, 255, 0.1)'
    })
    cancelButton.addEventListener('click', () => this.handleCancel())

    buttonContainer.appendChild(cancelButton)
    buttonContainer.appendChild(okButton)
    content.appendChild(buttonContainer)

    this.dialog.appendChild(content)
    document.body.appendChild(this.dialog)

    // Handle ESC key
    this.dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.handleCancel()
      } else if (e.key === 'Enter') {
        this.handleOK()
      }
    })

    // Click outside to close
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) {
        this.handleCancel()
      }
    })
  }

  /**
   * Create a coordinate input field
   */
  private createCoordinateInput(axis: string, color: string): HTMLInputElement {
    const input = document.createElement('input')
    input.type = 'number'
    input.step = '0.1'
    input.placeholder = '0.0'
    input.style.cssText = `
      background: rgba(255, 255, 255, 0.1);
      border: 2px solid rgba(255, 255, 255, 0.2);
      color: white;
      padding: 10px 12px;
      border-radius: 6px;
      font-size: 14px;
      font-family: 'Consolas', 'Monaco', monospace;
      transition: border-color 0.2s;
      width: 100%;
    `

    input.addEventListener('focus', () => {
      input.style.borderColor = color
      input.select()
    })

    input.addEventListener('blur', () => {
      input.style.borderColor = 'rgba(255, 255, 255, 0.2)'
    })

    return input
  }

  /**
   * Create input row with label
   */
  private createInputRow(label: string, input: HTMLInputElement, color: string): HTMLElement {
    const row = document.createElement('div')
    row.style.cssText = `
      display: flex;
      align-items: center;
      gap: 12px;
    `

    const labelEl = document.createElement('label')
    labelEl.textContent = label
    labelEl.style.cssText = `
      font-size: 14px;
      font-weight: 600;
      color: ${color};
      min-width: 20px;
    `

    row.appendChild(labelEl)
    row.appendChild(input)

    return row
  }

  /**
   * Show the dialog and return a promise with the result
   */
  show(defaultValue?: THREE.Vector3): Promise<THREE.Vector3 | null> {
    return new Promise((resolve) => {
      this.resolveCallback = resolve

      // Set default values
      if (defaultValue) {
        if (this.xInput) this.xInput.value = defaultValue.x.toFixed(1)
        if (this.yInput) this.yInput.value = defaultValue.y.toFixed(1)
        if (this.zInput) this.zInput.value = defaultValue.z.toFixed(1)
      } else {
        if (this.xInput) this.xInput.value = '0.0'
        if (this.yInput) this.yInput.value = '0.0'
        if (this.zInput) this.zInput.value = '0.0'
      }

      // Show dialog
      if (this.dialog) {
        this.dialog.showModal()

        // Focus first input
        setTimeout(() => {
          if (this.xInput) {
            this.xInput.focus()
            this.xInput.select()
          }
        }, 100)
      }
    })
  }

  /**
   * Handle OK button click
   */
  private handleOK() {
    const x = parseFloat(this.xInput?.value || '0')
    const y = parseFloat(this.yInput?.value || '0')
    const z = parseFloat(this.zInput?.value || '0')

    // Validate
    if (isNaN(x) || isNaN(y) || isNaN(z)) {
      alert('Please enter valid numbers for all coordinates')
      return
    }

    const result = new THREE.Vector3(x, y, z)

    if (this.dialog) {
      this.dialog.close()
    }

    if (this.resolveCallback) {
      this.resolveCallback(result)
      this.resolveCallback = null
    }
  }

  /**
   * Handle Cancel button click
   */
  private handleCancel() {
    if (this.dialog) {
      this.dialog.close()
    }

    if (this.resolveCallback) {
      this.resolveCallback(null)
      this.resolveCallback = null
    }
  }

  /**
   * Dispose of the dialog
   */
  dispose() {
    if (this.dialog) {
      document.body.removeChild(this.dialog)
      this.dialog = null
    }
    this.xInput = null
    this.yInput = null
    this.zInput = null
    this.resolveCallback = null
  }
}
