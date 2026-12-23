import { defineConfig } from 'vite';
import settings from './game.json' with { type: 'json' };
import { applySettings } from './settings.mjs';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  preview: { allowedHosts: true },
  plugins: [{
    name: 'game-settings-in-page',
    transformIndexHtml: { order: 'post', handler: (html) => applySettings(html, settings) },
  }],
});
