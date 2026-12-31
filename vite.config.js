import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/feasibility-first-ev-charging/' : '/',
  plugins: [react()],
});
