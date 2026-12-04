import type { NextConfig } from "next";

// Sites allowed to show the dashboard in an iframe (e.g. the ADO "Embedded Webpage" widget).
const frameAncestors = (process.env.FRAME_ANCESTORS ?? "https://dev.azure.com https://*.visualstudio.com").trim();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/login", destination: "/", permanent: false }];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: `frame-ancestors 'self' ${frameAncestors}` },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }];
  },
};

export default nextConfig;
