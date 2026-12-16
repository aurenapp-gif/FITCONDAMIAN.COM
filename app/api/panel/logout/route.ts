import { NextResponse } from "next/server";
import { COOKIE } from "../../../_panel/auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}

// Sesión caducada o acceso cambiado: borra la cookie y vuelve a la pantalla de entrar.
export async function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/panel-fcd/entrar", req.url));
  res.cookies.set(COOKIE, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}
