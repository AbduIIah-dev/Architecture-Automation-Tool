import {defineConfig} from 'vite'
export default defineConfig({base:'./',build:{rollupOptions:{input:{editor:'index.html',demo:'demo.html'}}}})
