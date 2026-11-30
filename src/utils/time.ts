// utils/time.ts
export function toWIBDateString(date: Date, format: "iso" | "display" = "iso"): string {
  // Konversi dari UTC ke WIB (UTC+7)
  const utc = date.getTime();
  const wibDate = new Date(utc + 7 * 60 * 60 * 1000); // tambah 7 jam dari UTC

  const yyyy = wibDate.getUTCFullYear();
  const mm = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wibDate.getUTCDate()).padStart(2, "0");

  if (format === "display") return `${dd}-${mm}-${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

export function getWIBTimestamp(format: "display" | "iso" = "display"): string {
  const utc = new Date().getTime();
  const wib = new Date(utc + 7 * 60 * 60 * 1000); // UTC+7

  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const min = String(wib.getUTCMinutes()).padStart(2, "0");
  const ss = String(wib.getUTCSeconds()).padStart(2, "0");

  if (format === "iso") return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
  return `${dd}-${mm}-${yyyy} ${hh}:${min}:${ss}`;
}

export function getWIBTimestampFromUTC(utcString: string): string {
  const s = String(utcString ?? "").trim();
  if (!s) return "-";

  // Postgres `timestamp without time zone` (mis. kolom updated_at) mengembalikan
  // string tanpa indikator zona, mis. "2026-11-26 04:09:01". JS akan menganggapnya
  // waktu LOKAL browser, padahal nilainya literal UTC. Normalisasi: tanpa zona => tambah "Z".
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const iso = hasZone ? s : s.replace(" ", "T") + "Z";

  const utc = new Date(iso).getTime();
  if (Number.isNaN(utc)) return "-";

  const wib = new Date(utc + 7 * 60 * 60 * 1000);

  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const min = String(wib.getUTCMinutes()).padStart(2, "0");
  const ss = String(wib.getUTCSeconds()).padStart(2, "0");

  return `${dd}-${mm}-${yyyy} ${hh}:${min}:${ss}`;
}

export function toWIBTimeString(waktu?: string): string {
  if (!waktu || typeof waktu !== "string") return "--:--:--";

  const parts = waktu.split(":");
  const hh = parts[0] ?? "00";
  const mm = parts[1] ?? "00";
  const ss = parts[2] ?? "00";

  return `${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:${ss.padStart(2, "0")}`;
}