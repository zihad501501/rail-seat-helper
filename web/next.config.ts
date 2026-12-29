import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV === 'development';
const agent = process.env.NEXT_PUBLIC_AGENT_URL || 'http://127.0.0.1:8765';
const { protocol, hostname, origin: agentOrigin } = new URL(agent);
// The agent runs on the visitor's own computer. Any other address would send trips to a stranger.
if (protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(hostname)) throw new Error('NEXT_PUBLIC_AGENT_URL must be http://127.0.0.1:<port>');

/** Pages are static files, so there is no per-request nonce and inline scripts must be allowed. See SECURITY_AUDIT_REPORT.md. */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${agentOrigin}${dev ? ' ws:' : ''}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "manifest-src 'self'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'], qualities: [60, 75] },
  turbopack: { root: import.meta.dirname, rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } } },
  experimental: { globalNotFound: true },
  async redirects() {
    return [
      { source: '/', has: [{ type: 'cookie', key: 'NEXT_LOCALE', value: 'bn' }], destination: '/bn', permanent: false },
      { source: '/', destination: '/en', permanent: false },
      { source: '/app/:path*', has: [{ type: 'cookie', key: 'NEXT_LOCALE', value: 'bn' }], destination: '/bn/app/:path*', permanent: false },
      { source: '/app/:path*', destination: '/en/app/:path*', permanent: false },
    ];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    }];
  },
};

export default nextConfig;
