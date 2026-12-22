import type { NextConfig } from "next";
import os from "node:os";
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

function getLocalDevIps(): string[] {
  try {
    const interfaces = os.networkInterfaces();
    const ips: string[] = [];
    for (const name of Object.keys(interfaces)) {
      for (const net of interfaces[name] || []) {
        if (net.family === "IPv4" && !net.internal) {
          ips.push(net.address);
        }
      }
    }
    return ips;
  } catch {
    return [];
  }
}

const envAllowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  turbopack: {},
  allowedDevOrigins: [
    ...getLocalDevIps(),
    ...envAllowedDevOrigins,
  ],

  serverExternalPackages: [
    "genkit",
    "@genkit-ai/core",
    "@genkit-ai/google-genai",
    "@genkit-ai/ai",
  ],

  images: {
    remotePatterns: [
      {
        //Per visualizzare le immagini del profilo degli utenti da Google
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },

  async redirects() {
    return [
      {
        source: "/genkit",
        destination: "/profilo/sviluppo/genkit",
        permanent: false,
      },
      {
        source: "/architettura",
        destination: "/profilo/sviluppo/genkit",
        permanent: false,
      },
    ];
  },

  webpack(config) {
    const existingIgnored = config.watchOptions?.ignored;
    const perfIgnoreGlob = "**/performance-data/**";
    if (Array.isArray(existingIgnored)) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [...existingIgnored, perfIgnoreGlob],
      };
    } else if (typeof existingIgnored === "string" && existingIgnored.length > 0) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [existingIgnored, perfIgnoreGlob],
      };
    } else {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [perfIgnoreGlob],
      };
    }
    return config;
  },
};

export default withSerwist(nextConfig);
