const config = {
  poweredByHeader: false,
  devIndicators: false,
  distDir:
    process.env.BK_SITE === "skole" && !process.env.VERCEL
      ? ".next-skole"
      : ".next",
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "Content-Security-Policy",
        value:
          "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
      },
    ];
    if (process.env.VERCEL_ENV === "preview")
      headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    return [{ source: "/:path*", headers }];
  },
};
export default config;
