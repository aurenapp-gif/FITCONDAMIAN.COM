import { NextResponse } from "next/server";
import { COOKIE, DURACION_EQUIPO_S, DURACION_S, contrasenaCorrecta, crearSesion, crearSesionEquipo } from "../../../_panel/auth";
import { claveCorrecta, guardarEquipo, leerEquipo, normalizarEmail } from "../../../_panel/equipo";

export const dynamic = "force-dynamic";

// Entrar al panel: con la contraseña general (acceso completo) o con correo + contraseña de una persona del equipo.
export async function POST(req: Request) {
  let clave = "", email = "";
  try {
    const b = (await req.json()) as { clave?: unknown; email?: unknown };
    clave = String(b.clave ?? ""); email = normalizarEmail(b.email);
  } catch {}
  if (!process.env.PANEL_PASSWORD) {
    return NextResponse.json({ error: "El panel aún no tiene contraseña configurada en Vercel." }, { status: 503 });
  }
  const cookie = (valor: string, maxAge: number) => {
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE, valor, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge });
    return res;
  };
  if (contrasenaCorrecta(clave)) return cookie((await crearSesion()) as string, DURACION_S);
  if (email) {
    const equipo = await leerEquipo();
    const m = equipo.find((x) => x.email === email);
    if (m && m.activo && m.clave && (await claveCorrecta(clave, m.clave))) {
      m.ultimoAcceso = new Date().toISOString();
      await guardarEquipo(equipo);
      return cookie((await crearSesionEquipo(m.email, m.areas, m.v)) as string, DURACION_EQUIPO_S);
    }
  }
  await new Promise((r) => setTimeout(r, 900)); // frena los intentos a lo bruto
  return NextResponse.json({ error: email ? "Correo o contraseña incorrectos." : "Contraseña incorrecta." }, { status: 401 });
}
