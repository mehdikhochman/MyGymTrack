import type { NextConfig } from 'next';
import pkg from './package.json';

// Version shown in Profile and used to name the offline cache (a new deployment = a new cache, data untouched).
const version = `${pkg.version}+${(process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7)}`;

const config: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_APP_VERSION: version },
  // Addresses of the previous MyGymTrack app (bookmarks, home-screen shortcuts, old notification links) lead to the matching screen.
  async redirects() {
    const to = (source: string, destination: string) => ({ source, destination, permanent: false });
    return [
      to('/seance/:id+', '/history'),
      to('/seance', '/train'),
      to('/progres', '/progress'),
      to('/reglages', '/profile'),
      to('/exercices/:id+', '/profile/exercises'),
      to('/exercices', '/profile/exercises'),
      to('/bienvenue', '/onboarding'),
      ...['/login', '/inscription', '/mot-de-passe', '/coach', '/nutrition'].map((s) => to(s, '/')),
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default config;
