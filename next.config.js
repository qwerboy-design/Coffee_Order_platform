/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  // 避免 next dev 自動在專案內產生或改寫 AGENTS.md
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
}

module.exports = nextConfig
