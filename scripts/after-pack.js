'use strict';

/* electron-builder afterPack hook: drop large GPU components the app never uses.
 *
 * - dxcompiler.dll (~25 MB): DirectX 12 shader compiler, only loaded for WebGPU (not used).
 * - vk_swiftshader.dll / vulkan-1.dll / vk_swiftshader_icd.json: software Vulkan
 *   renderer used only as a WebGPU/WebGL fallback (not used; the UI is plain DOM/CSS).
 *
 * ANGLE's D3D11 renderer (libEGL.dll, libGLESv2.dll, d3dcompiler_47.dll) and all
 * Chromium/Electron core files are kept. Verified by smoke-testing the built exe.
 */

const fs = require('fs');
const path = require('path');

const UNUSED = ['dxcompiler.dll', 'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll'];

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  for (const name of UNUSED) {
    const target = path.join(context.appOutDir, name);
    try {
      fs.rmSync(target, { force: true });
    } catch {
      /* ignore */
    }
  }
};
