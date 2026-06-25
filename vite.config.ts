import { defineConfig } from 'vite';

// base: './' so the built bundle works whether it's served from the
// site root or a subfolder on ivan.bar (or opened via a local server).
export default defineConfig({
  base: './',
});
