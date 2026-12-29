import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  // Evita publicar en la demo una compilación con la configuración de otro proyecto.
  if (mode === 'demo') {
    const env = loadEnv(mode, process.cwd())
    if (env.VITE_FIREBASE_PROJECT_ID !== 'caserito-demo' || env.VITE_USE_EMULATORS !== 'false') {
      throw new Error('Falta .env.demo.local: copia .env.demo.example con ese nombre.')
    }
  }
  return {
    plugins: [vue()],
    server: { port: 5173 },
  }
})
