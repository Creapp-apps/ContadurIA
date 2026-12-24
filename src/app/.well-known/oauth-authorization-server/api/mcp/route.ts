import { opciones, servidorAutorizacion } from "@/lib/mcp/metadata";

export const GET = (req: Request) => servidorAutorizacion(req);
export const OPTIONS = opciones;
