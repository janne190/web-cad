import { defineConfig } from 'vite'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

export default defineConfig({
  plugins: [
    wasm(),
    topLevelAwait()
  ],
  server: {
    port: 3000,
    watch: {
      // Ignore packages directory to avoid loading Manifold examples
      ignored: ['**/packages/**']
    }
  },
  optimizeDeps: {
    // Exclude packages directory from dependency optimization
    exclude: ['packages', 'manifold-3d']
  }
})
