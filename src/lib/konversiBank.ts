/**
 * Konversi keterangan mutasi bank (BCA) → keterangan bersih siap copas.
 *
 * Format sumber (kolom C rekening koran), dipisah baris baru:
 *   TRSF E-BANKING DB
 *   0211/FTSCY/WS95321        <- kode batch, dibuang
 *   BCA261102163017819        <- no. referensi, dibuang
 *   Gaji Oktober 2026         <- keterangan, dipertahankan
 *   PATRICIA SHERLY ME        <- nama lawan, opsional dibuang
 */

export type RuleKind = "buangBaris" | "buangPrefix";

export interface KonversiRule {
  id: string;
  kind: RuleKind;
  /** buangBaris = regex; buangPrefix = daftar prefix literal dipisah koma */
  pattern: string;
  enabled: boolean;
  keterangan?: string;
  /** true = aturan bawaan sistem, tidak boleh dihapus user */
  locked?: boolean;
}

export interface KonversiOptions {
  /** Buang baris terakhir (biasanya nama lawan transaksi) */
  buangNamaLawan: boolean;
  /** Rapatkan spasi ganda */
  rapatkanSpasi: boolean;
  /** Gabung "TRANSFER KE 028" + nama jadi satu baris, buang kode "KE 028" */
  gabungTransfer: boolean;
}

export interface CellResult {
  input: string;
  output: string;
  srcLines: number;
  outLines: number;
}

export const DEFAULT_OPTIONS: KonversiOptions = {
  buangNamaLawan: false,
  rapatkanSpasi: true,
  gabungTransfer: false,
};

/** Baris jenis transaksi bank — dibuang. CATATAN: BI-FAST DB/CR DIPERTAHANKAN
 * (satu-satunya penanda jenis transfer pada transaksi BI-FAST, mis. BIAYA TXN). */
const HEADER_TRANSAKSI = [
  /^TRSF\s+E-BANKING\s+(CR|DB)\b/i,
  /^BA\s+JASA\s+E-BANKING\b/i,
  /^SETORAN\s+TUNAI\b/i,
  /^TARIKAN\s+TUNAI\b/i,
];

/** Kode batch: 0211/FTSCY/WS95321, 0411/FTFVA/WS95321, dst. */
const KODE_BATCH = /^\d{4}\/(FT[A-Z]{3}|FT[A-Z]{2})\/WS\d+\s*$/i;

/** Nomor referensi BCA: BCA + 8..19 digit. */
const NO_REF_BCA = /^BCA\d{8,}\s*$/i;

/** Kode channel BCA yang tidak informatif. */
const KODE_CHANNEL = /^(MBB|IB|MB|ATM|TELER)\s*$/i;

export const DEFAULT_RULES: KonversiRule[] = [
  {
    id: "sys-header",
    kind: "buangBaris",
    pattern: "(bawaan) jenis transaksi bank",
    enabled: true,
    locked: true,
    keterangan: "Buang baris jenis transaksi: TRSF E-BANKING, BI-FAST, BA JASA, SETORAN/TARIKAN TUNAI",
  },
  {
    id: "sys-batch",
    kind: "buangBaris",
    pattern: "(bawaan) kode batch",
    enabled: true,
    locked: true,
    keterangan: "Buang kode pengiriman: 0211/FTSCY/WS95321 dan sejenisnya",
  },
  {
    id: "sys-ref",
    kind: "buangBaris",
    pattern: "(bawaan) no. referensi BCA",
    enabled: true,
    locked: true,
    keterangan: "Buang nomor referensi: BCA261102163017819 dan sejenisnya",
  },
  {
    id: "sys-channel",
    kind: "buangBaris",
    pattern: "(bawaan) kode channel",
    enabled: true,
    locked: true,
    keterangan: "Buang kode kanal singkat: MBB, IB, MB, ATM (bukan keterangan transaksi)",
  },
  {
    id: "buang-ppu",
    kind: "buangBaris",
    pattern: "^PPU_[A-Z0-9]+\\s*$",
    enabled: false,
    keterangan: "Buang kode internal: PPU_6GKRBA00000000 (opsional)",
  },
  {
    id: "buang-prefix-angka",
    kind: "buangPrefix",
    pattern: "70001/,19019/",
    enabled: false,
    keterangan: "Abaikan angka di depan keterangan: 70001/GOPAY TOPUP → GOPAY TOPUP (opsional)",
  },
];

export function buatRuleBaru(): KonversiRule {
  return {
    id: `rule-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    kind: "buangBaris",
    pattern: "",
    enabled: true,
    keterangan: "",
  };
}

function applyBuangPrefix(line: string, prefixes: string[]): string {
  let out = line;
  for (const raw of prefixes) {
    const p = raw.trim();
    if (!p) continue;
    const re = new RegExp(`^\\s*${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`, "i");
    if (re.test(out)) {
      out = out.replace(re, "");
      break;
    }
  }
  return out;
}

/**
 * Konversi satu sel keterangan.
 * @param raw teks asli kolom C (boleh mengandung \r\n)
 * @param rules kriteria konversi tambahan dari UI
 * @param opts opsi perilaku
 */
export function konversiKeterangan(
  raw: string,
  rules: KonversiRule[] = DEFAULT_RULES,
  opts: KonversiOptions = DEFAULT_OPTIONS
): CellResult {
  const input = String(raw ?? "");
  if (!input.trim()) return { input, output: "", srcLines: 0, outLines: 0 };

  const aktif = rules.filter((r) => r.enabled);
  const buangBaris = aktif.filter((r) => r.kind === "buangBaris" && !r.locked);
  const buangPrefix = aktif
    .filter((r) => r.kind === "buangPrefix")
    .flatMap((r) => r.pattern.split(","));

  const rawLines = input.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];

  for (const line of rawLines) {
    const t = line.trim();
    if (t === "") continue;

    // 1) aturan bawaan (selalu aktif)
    if (HEADER_TRANSAKSI.some((re) => re.test(t))) continue;
    if (KODE_BATCH.test(t)) continue;
    if (NO_REF_BCA.test(t)) continue;
    if (KODE_CHANNEL.test(t)) continue;

    // 2) aturan buang baris dari UI
    let dibuang = false;
    for (const rule of buangBaris) {
      try {
        if (new RegExp(rule.pattern, "i").test(t)) {
          dibuang = true;
          break;
        }
      } catch {
        /* regex tidak valid → lewati */
      }
    }
    if (dibuang) continue;

    // 3) buang prefix literal
    let out = buangPrefix.length ? applyBuangPrefix(line, buangPrefix) : line;
    if (opts.rapatkanSpasi) out = out.replace(/[ \t]{2,}/g, " ");
    out = out.trim();
    if (out === "") continue;

    kept.push(out);
  }

  // 4) gabung "TRANSFER KE 028" + nama, dan buang fragmen "KE 028"
  let hasil = kept;
  if (opts.gabungTransfer) {
    const merged: string[] = [];
    for (let i = 0; i < hasil.length; i++) {
      const cur = hasil[i];
      const next = hasil[i + 1];
      if (next && /^TRANSFER(\s+KE\s+\d+)?$/i.test(cur)) {
        const tanpaKe = cur.replace(/\s+KE\s+\d+$/i, "");
        merged.push(`${tanpaKe} ${next}`.replace(/[ \t]{2,}/g, " ").trim());
        i++;
        continue;
      }
      merged.push(cur);
    }
    hasil = merged;
  }

  // 5) buang nama lawan (baris terakhir) bila diminta
  if (opts.buangNamaLawan && hasil.length > 1) {
    hasil = hasil.slice(0, -1);
  }

  return {
    input,
    output: hasil.join("\n"),
    srcLines: rawLines.filter((l) => l.trim() !== "").length,
    outLines: hasil.length,
  };
}

const RULES_KEY = "konversi_rules_v1";
const OPTS_KEY = "konversi_options_v1";

export function loadRules(): KonversiRule[] {
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return DEFAULT_RULES.map((r) => ({ ...r }));
    const parsed = JSON.parse(raw) as KonversiRule[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_RULES.map((r) => ({ ...r }));
    }
    // pastikan aturan sistem selalu ada
    const ids = new Set(parsed.map((r) => r.id));
    const missing = DEFAULT_RULES.filter((r) => r.locked && !ids.has(r.id));
    return [...DEFAULT_RULES.filter((r) => r.locked), ...parsed.filter((r) => !r.locked), ...missing];
  } catch {
    return DEFAULT_RULES.map((r) => ({ ...r }));
  }
}

export function saveRules(rules: KonversiRule[]) {
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    /* abaikan */
  }
}

export function loadOptions(): KonversiOptions {
  try {
    const raw = localStorage.getItem(OPTS_KEY);
    if (!raw) return { ...DEFAULT_OPTIONS };
    return { ...DEFAULT_OPTIONS, ...(JSON.parse(raw) as Partial<KonversiOptions>) };
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveOptions(opts: KonversiOptions) {
  try {
    localStorage.setItem(OPTS_KEY, JSON.stringify(opts));
  } catch {
    /* abaikan */
  }
}
