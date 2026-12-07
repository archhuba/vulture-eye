import type { GraphicsQuality, ResolvedGraphicsQuality } from '../types';

export interface GraphicsTierProfile {
  tier: ResolvedGraphicsQuality;
  pixelRatioCap: number;
  mobilePixelRatioCap: number;
  shadowsAllowed: boolean;
  shadowMapSize: 0 | 512 | 1024 | 2048;
  dustEnabled: boolean;
  dustDensity: number;
  rainEnabled: boolean;
  rainDensity: number;
  postProcessingEnabled: boolean;
  filmGrainEnabled: boolean;
  volumetricEnabled: boolean;
  secondaryLightsScale: number;
  anisotropy: 1 | 2 | 4 | 16;
  envIntensity: number;
  fogDensity: number;
  materialPrecision: 'mediump' | null;
}

export const GRAPHICS_TIER_PROFILES: Record<ResolvedGraphicsQuality, GraphicsTierProfile> = {
  potato: {
    tier: 'potato',
    pixelRatioCap: 0.75,
    mobilePixelRatioCap: 0.75,
    shadowsAllowed: false,
    shadowMapSize: 0,
    dustEnabled: false,
    dustDensity: 0,
    rainEnabled: false,
    rainDensity: 0,
    postProcessingEnabled: false,
    filmGrainEnabled: false,
    volumetricEnabled: false,
    secondaryLightsScale: 0,
    anisotropy: 1,
    envIntensity: 0.016,
    fogDensity: 0.098,
    materialPrecision: 'mediump',
  },
  low: {
    tier: 'low',
    pixelRatioCap: 1.0,
    mobilePixelRatioCap: 0.85,
    shadowsAllowed: true,
    shadowMapSize: 512,
    dustEnabled: false,
    dustDensity: 0,
    rainEnabled: true,
    rainDensity: 0.38,
    postProcessingEnabled: false,
    filmGrainEnabled: false,
    volumetricEnabled: false,
    secondaryLightsScale: 0.7,
    anisotropy: 2,
    envIntensity: 0.024,
    fogDensity: 0.108,
    materialPrecision: 'mediump',
  },
  medium_low: {
    tier: 'medium_low',
    pixelRatioCap: 1.35,
    mobilePixelRatioCap: 1.25,
    shadowsAllowed: false,
    shadowMapSize: 0,
    dustEnabled: true,
    dustDensity: 0.45,
    rainEnabled: true,
    rainDensity: 0.52,
    postProcessingEnabled: false,
    filmGrainEnabled: false,
    volumetricEnabled: true,
    secondaryLightsScale: 0.85,
    anisotropy: 4,
    envIntensity: 0.032,
    fogDensity: 0.115,
    materialPrecision: null,
  },
  medium: {
    tier: 'medium',
    pixelRatioCap: 1.4,
    mobilePixelRatioCap: 1.25,
    shadowsAllowed: true,
    shadowMapSize: 1024,
    dustEnabled: true,
    dustDensity: 0.65,
    rainEnabled: true,
    rainDensity: 0.68,
    postProcessingEnabled: true,
    filmGrainEnabled: true,
    volumetricEnabled: true,
    secondaryLightsScale: 0.88,
    anisotropy: 4,
    envIntensity: 0.035,
    fogDensity: 0.118,
    materialPrecision: null,
  },
  high: {
    tier: 'high',
    pixelRatioCap: 2.0,
    mobilePixelRatioCap: 1.75,
    shadowsAllowed: true,
    shadowMapSize: 2048,
    dustEnabled: true,
    dustDensity: 1.0,
    rainEnabled: true,
    rainDensity: 1.0,
    postProcessingEnabled: true,
    filmGrainEnabled: true,
    volumetricEnabled: true,
    secondaryLightsScale: 1.0,
    anisotropy: 16,
    envIntensity: 0.04,
    fogDensity: 0.125,
    materialPrecision: null,
  },
};

export interface HardwareProbeResult {
  tier: ResolvedGraphicsQuality;
  isSoftwareGl: boolean;
  gpuRenderer: string;
  isMobile: boolean;
  cores: number;
  deviceMemoryGb: number | null;
}

export function probeHardwareWebGL(): { gpuRenderer: string; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { gpuRenderer: 'unknown', isSoftwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { gpuRenderer: 'unavailable', isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuRenderer = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(
      gpuRenderer,
    );
    return { gpuRenderer, isSoftwareGl };
  } catch {
    return { gpuRenderer: 'error', isSoftwareGl: true };
  }
}

/**
 * Startup-only hardware detection for 'auto' mode.
 * Analyzes device class, CPU concurrency, device memory, and WebGL UNMASKED_RENDERER_WEBGL.
 * Never mutates settings mid-gameplay.
 */
export function detectAutoGraphicsTier(
  existingProbe?: { gpuRenderer: string; isSoftwareGl: boolean },
): HardwareProbeResult {
  const { gpuRenderer, isSoftwareGl } = existingProbe ?? probeHardwareWebGL();
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      window.matchMedia('(pointer: coarse)').matches);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
  const isMobile =
    isMobileUa ||
    (isTouch &&
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 1024px)').matches);

  const cores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency > 0
      ? navigator.hardwareConcurrency
      : isMobile
        ? 4
        : 8;

  const rawMem =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const deviceMemoryGb =
    typeof rawMem === 'number' && Number.isFinite(rawMem) && rawMem > 0 ? rawMem : null;

  let tier: ResolvedGraphicsQuality;

  if (isSoftwareGl) {
    tier = 'potato';
  } else if (
    (deviceMemoryGb !== null && deviceMemoryGb <= 2) ||
    cores <= 2
  ) {
    tier = 'potato';
  } else {
    const isUltraWeakGpu =
      /Mali-(T|G[34]\d(?!\d)|G5[0-2](?!\d))|Adreno\s*\(TM\)\s*[345]\d\d|PowerVR|VideoCore|Intel.*(HD|UHD)\s*Graphics\s*(4|5|6)\d{2}\b|Intel.*Bay Trail|Intel.*Braswell/i.test(
        gpuRenderer,
      );
    const isMidLowMobileGpu =
      /Mali-G(5[3-9]|6\d|7[0-6])(?!\d)|Adreno\s*\(TM\)\s*6[1-3]\d|Xclipse\s*5\d{2}/i.test(
        gpuRenderer,
      );
    const isStrongDesktopGpu =
      /RTX\s*\d+|GTX\s*(10|16|20|30|40)\d{2}|Radeon\s*(RX|PRO\s*W)|Arc\s*A\d+|Apple\s*M[1-9]/i.test(
        gpuRenderer,
      );
    const isMidGpu =
      /Apple\s*GPU|Iris|Radeon|Vega|Adreno\s*\(TM\)\s*(6[4-9]\d|7\d\d)|Mali-G7[7-9]|Mali-G[89]\d|Mali-G[67][12]\d|Immortalis|Intel.*UHD|Intel.*Arc/i.test(
        gpuRenderer,
      );

    if (isUltraWeakGpu) {
      tier = isMobile || (deviceMemoryGb !== null && deviceMemoryGb <= 3) || cores <= 4 ? 'potato' : 'low';
    } else if (isStrongDesktopGpu && !isMobile) {
      tier = cores >= 4 && (deviceMemoryGb === null || deviceMemoryGb >= 4) ? 'high' : 'medium';
    } else if (isMobile) {
      if (isMidLowMobileGpu) {
        tier =
          deviceMemoryGb !== null && deviceMemoryGb <= 3 && cores <= 4
            ? 'potato'
            : 'medium_low';
      } else if (isMidGpu && cores >= 6 && (deviceMemoryGb === null || deviceMemoryGb >= 4)) {
        tier = 'medium';
      } else if (deviceMemoryGb !== null && deviceMemoryGb <= 3 && cores <= 4) {
        tier = 'potato';
      } else {
        tier = 'medium_low';
      }
    } else if (isMidGpu) {
      if (cores >= 8 && (deviceMemoryGb === null || deviceMemoryGb >= 8) && /M[1-9]|Iris\s*Xe|Radeon/i.test(gpuRenderer)) {
        tier = 'medium';
      } else {
        tier = cores >= 4 ? 'medium' : 'low';
      }
    } else {
      // Generic / masked WebGL renderer string fallback
      if (cores >= 8 && (deviceMemoryGb === null || deviceMemoryGb >= 8)) {
        tier = 'high';
      } else if (cores >= 4 && (deviceMemoryGb === null || deviceMemoryGb >= 4)) {
        tier = 'medium';
      } else {
        tier = 'low';
      }
    }
  }

  return {
    tier,
    isSoftwareGl,
    gpuRenderer,
    isMobile,
    cores,
    deviceMemoryGb,
  };
}

export function resolveGraphicsQuality(
  quality: GraphicsQuality | undefined,
  autoDetectedTier: ResolvedGraphicsQuality,
): ResolvedGraphicsQuality {
  if (!quality || quality === 'auto') {
    return autoDetectedTier;
  }
  return quality;
}

export function getGraphicsProfile(
  quality: GraphicsQuality | undefined,
  autoDetectedTier: ResolvedGraphicsQuality,
): GraphicsTierProfile {
  return GRAPHICS_TIER_PROFILES[resolveGraphicsQuality(quality, autoDetectedTier)];
}
