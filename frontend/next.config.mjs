/** @type {import('next').NextConfig} */
// Normal (server) build by default, which is what AWS Amplify uses.
// The GitHub Pages workflow sets STATIC_EXPORT=true to build plain static files instead.
const staticExport = process.env.STATIC_EXPORT === 'true';

const nextConfig = {
  reactStrictMode: true,
  ...(staticExport
    ? {
        output: 'export',
        trailingSlash: true,
        images: { unoptimized: true },
        basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
      }
    : {}),
};

export default nextConfig;
