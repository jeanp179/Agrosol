/** Formatos para MOSTRAR (no para calcular dinero: eso va con numeric en la DB / money.ts). */

const usd = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const qty = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 3 });
// Fechas "YYYY-MM-DD" se interpretan en UTC: formatear en UTC evita que salgan un día antes en Ecuador.
const day = new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const formatUSD = (n: number | string) => usd.format(Number(n));
export const formatQty = (n: number | string, unit?: string) => `${qty.format(Number(n))}${unit ? ` ${unit}` : ""}`;
export const formatDate = (iso: string) => day.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
