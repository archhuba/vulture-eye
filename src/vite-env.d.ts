/// <reference types="vite/client" />

declare module 'virtual:active-asset-manifest' {
  export interface ActiveManifestAssetEntry {
    url: string;
    category: 'image' | 'video' | 'audio' | 'voice';
  }

  export const ACTIVE_ASSETS: readonly ActiveManifestAssetEntry[];
}
