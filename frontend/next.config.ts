import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV !== "production";

/* Content-Security-Policy: what a page may load and talk to. Scripts and styles only from this site (Next.js
   needs its inline bootstrap scripts); requests only to this site and Google Translate (the post editor);
   the site cannot be framed by other sites. A script injected into a page cannot send data elsewhere. */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self' https://translate.googleapis.com${isDev ? " ws: http://localhost:*" : ""}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  // Browsers use HTTPS for this site for 2 years, even when someone types http://
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Docker uchun: build natijasi node_modules'siz mustaqil server bo'ladi (.next/standalone).
  output: "standalone",
  // Do not tell everyone which framework runs the site.
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  // Faqat hostname tekshiriladi (port yozilmaydi). Lokal tarmoqdagi boshqa qurilmalar
  // (telefon, noutbuk: http://192.168.x.x:3000) ham JS yuklay olishi uchun IP diapazonlari qo'shilgan.
  // Aks holda sahifa "jonlanmaydi": tugmalar (Send code, Sign in) ishlamaydi.
  allowedDevOrigins: [
    "127.0.0.1",
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    ...(process.env.ALLOWED_DEV_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? []),
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  async redirects() {
    // One address for the site: www.bahodirbek.uz/... -> bahodirbek.uz/... (search engines see one site)
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.bahodirbek.uz" }],
        destination: "https://bahodirbek.uz/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*/",
        destination: `${BACKEND_URL}/api/v1/:path*/`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${BACKEND_URL}/api/v1/:path*/`,
      },
      {
        source: "/media/:path*",
        destination: `${BACKEND_URL}/media/:path*`,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
      },
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
