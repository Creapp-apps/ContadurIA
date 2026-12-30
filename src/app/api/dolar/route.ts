import { connection, type NextRequest } from "next/server";
import { dolarDe } from "@/lib/dolar";
import { CASA } from "@/lib/regla-dolar";

export async function GET(req: NextRequest) {
  await connection();
  // Solo las casas conocidas: el valor va dentro de la dirección que se consulta.
  const pedida = req.nextUrl.searchParams.get("casa");
  return Response.json(await dolarDe(Object.values(CASA).find((c) => c === pedida) ?? "blue"));
}
