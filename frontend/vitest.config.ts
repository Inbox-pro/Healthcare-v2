import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Unit tests only. Kept separate from vite.config.ts so the app build is unchanged.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
