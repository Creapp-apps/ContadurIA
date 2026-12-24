import { opciones, recursoProtegido } from "@/lib/mcp/metadata";

export const GET = (req: Request) => recursoProtegido(req);
export const OPTIONS = opciones;
