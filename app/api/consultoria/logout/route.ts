import { NextResponse } from "next/server";
import { COOKIE_CONSUL } from "../../../_panel/consultoria";

export const dynamic = "force-dynamic";
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_CONSUL, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}
