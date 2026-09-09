import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    allowedHosts: true,
    watch: {
      usePolling: true,
      interval: 100
    }
  }
});
