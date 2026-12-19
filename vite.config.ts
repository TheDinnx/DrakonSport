import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

const seal = (): Plugin => ({
  name: 'drakon-seal',
  apply: 'build',
  enforce: 'post',
  renderChunk(code, chunk) {
    const ours = Object.keys(chunk.modules).some((id) => id.includes('/src/'));
    if (!ours) return null;
    const result = JavaScriptObfuscator.obfuscate(code, {
      compact: true,
      target: 'browser',
      stringArray: true,
      stringArrayThreshold: 0.85,
      stringArrayEncoding: ['base64'],
      stringArrayRotate: true,
      stringArrayShuffle: true,
      stringArrayWrappersCount: 2,
      stringArrayWrappersType: 'function',
      splitStrings: true,
      splitStringsChunkLength: 6,
      identifierNamesGenerator: 'hexadecimal',
      renameGlobals: false,
      numbersToExpressions: true,
      simplify: true,
      transformObjectKeys: false,
      selfDefending: false,
      debugProtection: false,
      unicodeEscapeSequence: false,
    });
    return { code: result.getObfuscatedCode(), map: null };
  },
});

export default defineConfig({
  plugins: [react(), seal()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('hls.js')) return 'stream';
          if (id.includes('node_modules')) return 'vendor';
          return undefined;
        },
      },
    },
  },
  esbuild: { legalComments: 'none', drop: ['console', 'debugger'] },
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://127.0.0.1:8788', changeOrigin: false } },
  },
});
