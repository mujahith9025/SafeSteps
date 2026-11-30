// Pre-cache 'server-only' stub for scripts executing outside Next.js webpack/turbopack bundler
try {
  const p = require.resolve('server-only')
  require.cache[p] = { id: p, filename: p, loaded: true, exports: {} }
} catch {}
