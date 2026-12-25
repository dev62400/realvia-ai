import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Rafraîchit la session et protège les pages privées. Les actions revérifient toujours la session elles-mêmes. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (all) => {
        for (const c of all) req.cookies.set(c.name, c.value);
        res = NextResponse.next({ request: req });
        for (const c of all) res.cookies.set(c.name, c.value, c.options);
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const p = req.nextUrl.pathname;
  const to = !data.user && (p.startsWith("/app") || p.startsWith("/admin")) ? "/connexion" : data.user && (p === "/connexion" || p === "/inscription") ? "/app" : null;
  if (!to) return res;
  const go = NextResponse.redirect(new URL(to, req.url));
  for (const c of res.cookies.getAll()) go.cookies.set(c);
  return go;
}
export const config = { matcher: ["/((?!_next/static|_next/image|api/stripe|api/worker|api/voix|sb/|favicon|icon|.*\\.(?:png|jpg|svg|webp|mp4|woff2)$).*)"] };
