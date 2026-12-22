import type { MetadataRoute } from 'next';

// Required for `output: 'export'` (static hosting on GitHub Pages).
export const dynamic = 'force-static';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

/** Lets FitCoach be installed to the home screen and launch full-screen like a native app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FitCoach',
    short_name: 'FitCoach',
    description: 'A workout plan built around your equipment, with a coach that tracks every set.',
    id: `${base}/`,
    start_url: `${base}/dashboard/`,
    scope: `${base}/`,
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait',
    background_color: '#EDF1F2',
    theme_color: '#2F6F7E',
    categories: ['health', 'fitness', 'lifestyle'],
    icons: [{ src: `${base}/icon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
