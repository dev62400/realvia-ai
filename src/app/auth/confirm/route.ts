import { NextResponse } from "next/server";
import { env } from "@/core/env";
import { userClient } from "@/server/session";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, code = q.get("code"), next = q.get("suite") ?? "/app";
  const safe = /^\/app(\/[\w/-]*)?$/.test(next) ? next : "/app";
  if (code) {
    const { error } = await (await userClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${env.appUrl}${safe}`);
  }
  return NextResponse.redirect(`${env.appUrl}/connexion?lien=expire`);
}
