import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
// The cloud lab is built on its own, after the game and its offline cache
// (package.json "build"), into dist/lab. The game's bundle and cache stay
// exactly as they are; the lab reads the game's assets from ../assets/.
export default defineConfig({
  root:fileURLToPath(new URL('.',import.meta.url)),
  base:'./',
  publicDir:false,
  build:{target:'es2022',outDir:'../dist/lab',emptyOutDir:true,chunkSizeWarningLimit:2000,
    rolldownOptions:{input:fileURLToPath(new URL('cloud.html',import.meta.url))}},
})
