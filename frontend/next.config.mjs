/** @type {import('next').NextConfig} */
// Static export so the site can be hosted on GitHub Pages.
// NEXT_PUBLIC_BASE_PATH is "/<repo-name>" on GitHub Pages and empty elsewhere.
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
};

export default nextConfig;
