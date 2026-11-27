/** Formatos para MOSTRAR (no para calcular dinero: eso va con numeric en la DB / money.ts). */

const usd = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const qty = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 3 });
// Fechas "YYYY-MM-DD" se interpretan en UTC: formatear en UTC evita que salgan un día antes en Ecuador.
const day = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const formatUSD = (n: number | string) => usd.format(Number(n));
export const formatQty = (n: number | string, unit?: string) => `${qty.format(Number(n))}${unit ? ` ${unit}` : ""}`;
export const formatDate = (iso: string) => day.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

// Fecha y hora en Ecuador. OJO: es-EC escribe la hora como "3:18 p. m." (ya termina en punto).
const dateTimeEc = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" });
export const formatDateTime = (iso: string) => dateTimeEc.format(new Date(iso));

/** Cierra una oración con punto sin duplicarlo ("… 3:18 p. m." no pasa a "p. m.."). */
export const endSentence = (text: string) => (text.trimEnd().endsWith(".") ? text.trimEnd() : `${text.trimEnd()}.`);
