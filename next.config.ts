import type { NextConfig } from 'next'
const config: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['pg', 'onnxruntime-web'],
  outputFileTracingIncludes: {
    '/api/chat': [
      './encoder/*',
      './node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}',
    ],
  },
  devIndicators: false,
  poweredByHeader: false,
}
export default config
