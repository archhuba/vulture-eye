import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const VIRTUAL_MANIFEST_ID = 'virtual:active-asset-manifest';
const RESOLVED_VIRTUAL_MANIFEST_ID = `\0${VIRTUAL_MANIFEST_ID}`;

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov']);
const IMAGE_EXTENSIONS = new Set(['.png', '.webp', '.jpg', '.jpeg', '.avif']);
const IGNORED_PUBLIC_IMAGE_NAMES = new Set([
  'favicon.png',
  'favicon.ico',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
]);

function walkDirectoryFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDirectoryFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function collectReferencedCustomAssets(srcDir: string): Set<string> {
  const referenced = new Set<string>();
  const srcFiles = walkDirectoryFiles(srcDir).filter(
    (file) =>
      /\.(ts|tsx|js|jsx)$/.test(file) &&
      !file.endsWith(`${path.sep}assetPreloader.ts`) &&
      !file.endsWith(`${path.sep}predictiveStager.ts`),
  );
  const pattern = /['"`](\/assets\/[^'"`]+)['"`]/g;
  for (const file of srcFiles) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(content)) !== null) {
        referenced.add(match[1]);
      }
    } catch {
      // Ignore unreadable source files
    }
  }
  return referenced;
}

function discoverActiveAssets(rootDir: string): Array<{
  url: string;
  category: 'image' | 'video' | 'audio' | 'voice';
}> {
  const publicDir = path.resolve(rootDir, 'public');
  const srcDir = path.resolve(rootDir, 'src');
  const discovered = new Map<
    string,
    {url: string; category: 'image' | 'video' | 'audio' | 'voice'}
  >();

  const addFile = (fullPath: string) => {
    const rel = path.relative(publicDir, fullPath).split(path.sep).join('/');
    const url = `/${rel}`;
    const ext = path.extname(fullPath).toLowerCase();
    if (AUDIO_EXTENSIONS.has(ext)) {
      const category = url.startsWith('/audio/voice/') ? 'voice' : 'audio';
      discovered.set(url, {url, category});
    } else if (VIDEO_EXTENSIONS.has(ext)) {
      discovered.set(url, {url, category: 'video'});
    } else if (IMAGE_EXTENSIONS.has(ext)) {
      discovered.set(url, {url, category: 'image'});
    }
  };

  // Scan active game media directories under public/
  for (const dirName of ['audio', 'video', 'textures']) {
    for (const file of walkDirectoryFiles(path.join(publicDir, dirName))) {
      addFile(file);
    }
  }

  for (const file of walkDirectoryFiles(path.join(publicDir, 'images'))) {
    if (IGNORED_PUBLIC_IMAGE_NAMES.has(path.basename(file).toLowerCase())) {
      continue;
    }
    addFile(file);
  }

  // Only include files in public/assets/ if actively referenced in source code and present on disk
  const referencedCustomAssets = collectReferencedCustomAssets(srcDir);
  for (const url of referencedCustomAssets) {
    const candidatePath = path.join(publicDir, url.replace(/^\/+/, ''));
    if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
      addFile(candidatePath);
    }
  }

  return Array.from(discovered.values()).sort((a, b) => a.url.localeCompare(b.url));
}

function activeAssetManifestPlugin(): Plugin {
  let rootDir = process.cwd();
  return {
    name: 'cheshm-active-asset-manifest',
    configResolved(config) {
      rootDir = config.root;
    },
    resolveId(id) {
      if (id === VIRTUAL_MANIFEST_ID) {
        return RESOLVED_VIRTUAL_MANIFEST_ID;
      }
      return undefined;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_MANIFEST_ID) {
        return undefined;
      }
      const assets = discoverActiveAssets(rootDir);
      return `export const ACTIVE_ASSETS = ${JSON.stringify(assets)};\n`;
    },
    configureServer(server) {
      const publicDir = path.resolve(rootDir, 'public');
      const invalidateManifest = (changedPath: string) => {
        if (!changedPath.startsWith(publicDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MANIFEST_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
        }
      };
      server.watcher.on('add', invalidateManifest);
      server.watcher.on('unlink', invalidateManifest);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      activeAssetManifestPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
