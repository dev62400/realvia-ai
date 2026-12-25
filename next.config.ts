import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  `img-src 'self' data: blob: ${supabase}`, `media-src 'self' blob: ${supabase} https://storage.googleapis.com https://api.elevenlabs.io`, `connect-src 'self' ${supabase}${dev ? " ws:" : ""}`,
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self' https://checkout.stripe.com https://billing.stripe.com", "object-src 'none'",
].join("; ");

// Mode personnel : la base locale n'est joignable que par ce relais, limité aux fichiers signés.
const personal = process.env.REALVIA_PERSO === "1" && supabase.startsWith("http://127.0.0.1");

const config: NextConfig = {
  ...(personal && {
    rewrites: async () => [{ source: "/sb/storage/v1/object/:path*", destination: `${supabase}/storage/v1/object/:path*` }],
    // GitHub Codespaces affiche le site à une adresse relayée, différente de celle que voit le serveur.
    experimental: { serverActions: { allowedOrigins: ["localhost:3000", "*.app.github.dev"] } },
  }),
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "sherpa-onnx-node"],
  outputFileTracingIncludes: { "/api/voix": ["./vendor/voix/*", "./node_modules/sherpa-onnx-node/**", "./node_modules/sherpa-onnx-linux-x64/**"], "/api/worker": ["./assets/fonts/*", "./node_modules/ffmpeg-static/ffmpeg", "./node_modules/@ffprobe-installer/linux-x64/ffprobe"] },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: csp }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default config;
