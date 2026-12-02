import { cookies } from "next/headers";
import { COOKIE_CONSUL, datosConsultoria, leerAcceso, sesionConsulValida } from "../_panel/consultoria";
import ConsultoriaClient from "./ConsultoriaClient";
import EntrarConsultoria from "./EntrarConsultoria";

// Panel para la consultoría: solo recuentos y tasas, sin dinero. La sesión se comprueba aquí, en el servidor.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Consultoria() {
  const acc = await leerAcceso();
  const sesion = cookies().get(COOKIE_CONSUL)?.value;
  if (!acc || !sesionConsulValida(sesion, acc)) return <EntrarConsultoria activo={Boolean(acc)} />;
  const datos = await datosConsultoria();
  return <ConsultoriaClient datos={datos} />;
}
