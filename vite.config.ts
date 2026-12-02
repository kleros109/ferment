import crypto from 'crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';

// LINT.IfChange(aistudio_media_plugin)
function aistudioMediaPlugin(): Plugin {
  return {
    name: 'vite-plugin-aistudio-media',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/assets/aistudio/')) {
          const rawPath = req.url.split('?')[0].split('#')[0];
          try {
            const decodedPath = decodeURIComponent(rawPath);
            const relativePath = decodedPath.replace(/^\//, '');
            const aistudioDir = path.resolve(
              __dirname,
              'public',
              'assets',
              'aistudio',
            );
            const filePath = path.resolve(__dirname, 'public', relativePath);
            if (
              filePath.startsWith(aistudioDir + path.sep) &&
              fs.existsSync(filePath) &&
              fs.statSync(filePath).isFile()
            ) {
              const ext = path.extname(filePath).toLowerCase();
              const mimeMap: Record<string, string> = {
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.webp': 'image/webp',
                '.svg': 'image/svg+xml',
                '.bmp': 'image/bmp',
                '.ico': 'image/x-icon',
                '.mp4': 'video/mp4',
                '.webm': 'video/webm',
                '.ogv': 'video/ogg',
                '.mp3': 'audio/mpeg',
                '.wav': 'audio/wav',
                '.ogg': 'audio/ogg',
                '.pdf': 'application/pdf',
              };
              res.setHeader(
                'Content-Type',
                mimeMap[ext] || 'application/octet-stream',
              );
              res.setHeader('Cache-Control', 'no-cache');
              fs.createReadStream(filePath).pipe(res);
              return;
            }
          } catch {
            // Fall through if URI decoding or file access fails
          }
        }
        next();
      });
    },
  };
}
// LINT.ThenChange(//depot/google3/java/com/google/alkali/boq/makersuite/applet_dev_service/templates/initializers/react_theme/vite.config.ts:aistudio_media_plugin)

/** Injects hashed bundle URLs and a content-derived cache name into dist/sw.js. */
function swPrecachePlugin(): Plugin {
  let outDir = 'dist';
  let writeEnabled = true;
  let assetUrls: string[] = [];
  let buildHash = '';

  return {
    name: 'vite-plugin-sw-precache',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
      writeEnabled = config.build.write !== false;
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((fileName) => fileName.startsWith('assets/'))
        .sort();
      assetUrls = files.map((fileName) => `/${fileName}`);
      const hash = crypto.createHash('sha256');
      for (const fileName of files) {
        hash.update(fileName);
        const entry = bundle[fileName];
        if (entry.type === 'chunk') hash.update(entry.code);
        else if (entry.type === 'asset') hash.update(entry.source);
      }
      const htmlEntry = bundle['index.html'];
      if (htmlEntry && htmlEntry.type === 'asset') {
        hash.update(htmlEntry.source);
      }
      buildHash = hash.digest('hex').slice(0, 8);
    },
    closeBundle() {
      if (!writeEnabled || !buildHash) return;
      const swPath = path.resolve(__dirname, outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      let sw = fs.readFileSync(swPath, 'utf8');
      sw = sw.replace(
        /const CACHE_NAME = '([^']+)';/,
        (_m, base) => `const CACHE_NAME = '${base}-${buildHash}';`,
      );
      sw = sw.replace(
        'const PRECACHE_ASSETS = [];',
        `const PRECACHE_ASSETS = ${JSON.stringify(assetUrls)};`,
      );
      fs.writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), aistudioMediaPlugin(), swPrecachePlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
