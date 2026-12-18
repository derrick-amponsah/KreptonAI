/** @type {import('next').NextConfig} */
export default {
  // Let slow API calls finish instead of the dev/prod proxy cutting them off after 30 seconds.
  experimental: { proxyTimeout: 120_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_PUBLIC_URL ?? "http://localhost:4000"}/:path*` }];
  },
};
