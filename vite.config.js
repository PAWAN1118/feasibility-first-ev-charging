import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/feasibility-first-ev-charging/',
  plugins: [react()],
});
