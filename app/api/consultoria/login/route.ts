import { NextResponse } from "next/server";
import { COOKIE_CONSUL, claveCorrecta, crearSesionConsul, leerAcceso } from "../../../_panel/consultoria";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let clave = "";
  try { clave = String(((await req.json()) as { clave?: unknown }).clave ?? "").trim().toLowerCase(); } catch {}
  const acc = await leerAcceso();
  if (!acc) return NextResponse.json({ error: "El acceso para la consultoría no está activado." }, { status: 403 });
  if (!claveCorrecta(clave, acc)) { await new Promise((r) => setTimeout(r, 900)); return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 }); }
  const sesion = crearSesionConsul(acc);
  if (!sesion) return NextResponse.json({ error: "No disponible." }, { status: 503 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_CONSUL, sesion, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
