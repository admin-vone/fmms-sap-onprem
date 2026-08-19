/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone', // Required for Docker standalone image
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    // The type gate is ON. Both tiers are at zero errors (`npm run typecheck`), so a type error now
    // fails the build instead of shipping. If this is ever flipped back to true, the build stops
    // being able to fail and a green build proves nothing.
    ignoreBuildErrors: false,
  },
  compiler: {
    // Strip console.* from the PRODUCTION browser bundle (keep error/warn); dev keeps all logs.
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  images: {
    unoptimized: true,
    // Add 'res.cloudinary.com' here for Cloudinary, 'localhost' for MinIO
    remotePatterns: [],
  },
  async rewrites() {
    // When Next.js runs inside Docker, it must route through the Docker DNS ('backend') 
    // rather than 'localhost' to reach the Express server for proxying.
    // SERVER_BASE_URL is set in docker-compose.yml to http://backend:5001
    const internalServerUrl = process.env.SERVER_BASE_URL || process.env.INTERNAL_SERVER_URL || process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:5001';
    
    return [
      {
        source: '/media/:path*',
        destination: `${internalServerUrl.replace('localhost', 'backend')}/media/:path*`
      }
    ]
  }
}

export default nextConfig