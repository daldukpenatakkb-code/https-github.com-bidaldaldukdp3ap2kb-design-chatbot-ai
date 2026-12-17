import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pdf-parse", "mammoth", "exceljs", "tesseract.js"],
  outputFileTracingIncludes: {
    "/api/**": ["./src/generated/**"],
    "/kb/**": ["./src/generated/**"],
    "/status/**": ["./src/generated/**"]
  },
  outputFileTracingExcludes: {
    "*": [
      "./knowledge-base/internal/**",
      "./scripts/**",
      "./tests/**"
    ]
  }
};

export default nextConfig;
