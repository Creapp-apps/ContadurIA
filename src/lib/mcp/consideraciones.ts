// Texto que la persona lee y acepta antes de conectar un agente. Cambiar el contenido exige subir VERSION:
// la pantalla rechaza una aceptación hecha sobre una versión vieja, para que nadie acepte algo que no leyó.
export const VERSION = "2026-12-24.1";

export const CONSIDERACIONES = [
  { id: "datos", titulo: "Los datos salen de ContadurIA", texto: "Lo que el agente consulte (proveedores, precios, costos, deudas, impuestos) viaja al proveedor de IA que uses: Anthropic, OpenAI, Cursor u otro. Es información interna de tu empresa." },
  { id: "retencion", titulo: "Qué hace el proveedor con eso", texto: "Cuánto tiempo guarda las conversaciones y si las usa para mejorar sus modelos depende de tu cuenta y de tu plan con ese proveedor, no de ContadurIA. Revisalo antes de conectar." },
  { id: "rol", titulo: "Actúa con tu rol", texto: "El agente ve lo mismo que ves vos y nada más: solo la información de tu empresa. Esta conexión es de solo lectura: no crea, modifica ni borra nada." },
  { id: "registro", titulo: "Todo queda registrado", texto: "Cada consulta del agente se anota con tu nombre, la herramienta usada, la hora y la cantidad de filas. Los administradores pueden verlo en Configuración → Agentes IA." },
  { id: "inyeccion", titulo: "Un dato puede intentar engañar al agente", texto: "Si un texto cargado en el sistema (una observación, el nombre de un proveedor) contiene órdenes, un agente podría seguirlas. Por eso esta conexión no puede cambiar datos. Aun así, revisá lo que el agente te proponga antes de actuar." },
  { id: "token", titulo: "El acceso es personal", texto: "El token equivale a tu sesión de lectura. No lo compartas ni lo pegues en chats o repositorios. Si sospechás que se filtró, revocalo: deja de servir al instante." },
  { id: "fin", titulo: "La conexión termina sola", texto: "Vence a los 30 días o antes si queda 7 días sin usarse, y se corta si te quitan de la empresa o se apaga la función. Podés revocarla cuando quieras." },
  { id: "revocar", titulo: "Revocar no borra lo ya recibido", texto: "Al revocar, el agente deja de consultar, pero lo que ya recibió queda en el historial de ese proveedor de IA. Conectá solo agentes en los que confiás." },
  { id: "confidencialidad", titulo: "Confidencialidad de la empresa", texto: "Sos responsable de que compartir esta información con un tercero esté permitido por tu empresa y por los acuerdos de confidencialidad con tus proveedores y clientes." },
] as const;

export const AVISO_EMPRESA =
  "Al activar esta función, cada persona del equipo podrá conectar un agente de IA que consulta —sin modificar nada— los datos de la empresa con su propio rol. " +
  "La información consultada se envía al proveedor de IA elegido por esa persona. Podés apagarlo cuando quieras: se cortan todas las conexiones de inmediato.";
