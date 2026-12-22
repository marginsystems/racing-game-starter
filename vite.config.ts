import { defineConfig } from 'vite';
import settings from './game.json' with { type: 'json' };

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  preview: { allowedHosts: true },
  plugins: [{
    name: 'game-settings-in-page',
    transformIndexHtml: (html) => html.replaceAll('%GAME_NAME%', escapeHtml(settings.name)).replaceAll('%GAME_TAGLINE%', escapeHtml(settings.tagline)),
  }],
});
