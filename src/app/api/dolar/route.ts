import { connection } from "next/server";
import { dolarBlue } from "@/lib/dolar";

export async function GET() {
  await connection();
  return Response.json(await dolarBlue());
}
