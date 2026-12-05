import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  FiUpload,
  FiDownload,
  FiCopy,
  FiTrash2,
  FiPlus,
  FiRefreshCw,
  FiInfo,
  FiCheck,
  FiAlertTriangle,
} from "react-icons/fi";
import {
  konversiKeterangan,
  buatRuleBaru,
  loadRules,
  saveRules,
  loadOptions,
  saveOptions,
  type KonversiOptions,
  type KonversiRule,
} from "../../lib/konversiBank";

/* ------------------------------------------------------------------ */
/* Tipe data                                                          */
/* ------------------------------------------------------------------ */

interface SrcRow {
  /** nomor baris asli di sheet (1-based) */
  rowNumber: number;
  date: string;
  raw: string;
}

interface SheetData {
  rows: SrcRow[];
  dataStartRow: number;
}

interface LastFile {
  fileName: string;
  sheetName: string;
  uploadedAt: string;
  sheetNames: string[];
  dataStartRow: number;
  rows: SrcRow[];
  /** hasil parse semua sheet — supaya pindah sheet tetap jalan setelah reload */
  sheetData?: Record<string, SheetData>;
  /** konten file asli (base64) — dipakai saat download agar file tetap utuh seperti aslinya */
  base64?: string;
}

const LAST_KEY = "konversi_last_file_v1";

/* ------------------------------------------------------------------ */
/* Helper baca sheet                                                  */
/* ------------------------------------------------------------------ */

function parseSheet(wb: XLSX.WorkBook, sheetName: string): { rows: SrcRow[]; dataStartRow: number } {
  const ws = wb.Sheets[sheetName];
  if (!ws) return { rows: [], dataStartRow: 6 };

  const grid = XLSX.utils.sheet_to_json<string[]>(ws, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: true,
  });

  // cari baris header: sel yang isinya "Keterangan"
  let headerIdx = -1;
  for (let i = 0; i < Math.min(grid.length, 40); i++) {
    const line = grid[i] || [];
    if (line.some((c) => String(c ?? "").trim().toLowerCase() === "keterangan")) {
      headerIdx = i;
      break;
    }
  }
  const start = headerIdx >= 0 ? headerIdx + 1 : 0;
  const rows: SrcRow[] = [];

  for (let i = start; i < grid.length; i++) {
    const line = grid[i] || [];
    const ket = String(line[2] ?? "");
    if (!ket.trim()) continue;
    rows.push({
      rowNumber: i + 1,
      date: String(line[1] ?? line[0] ?? ""),
      raw: ket,
    });
  }

  return { rows, dataStartRow: start + 1 };
}

function bacaLocalStorage(): LastFile | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastFile;
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Komponen                                                           */
/* ------------------------------------------------------------------ */

export default function KonversiPage() {
  const fileRef = useRef<HTMLInputElement>(null);

  const [last, setLast] = useState<LastFile | null>(null);
  const [rows, setRows] = useState<SrcRow[]>([]);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>("");
  const [dataStartRow, setDataStartRow] = useState<number>(6);
  const [fileName, setFileName] = useState<string>("");
  const [uploadedAt, setUploadedAt] = useState<string>("");

  const [rules, setRules] = useState<KonversiRule[]>(() => loadRules());
  const [opts, setOpts] = useState<KonversiOptions>(() => loadOptions());

  /** hasil edit manual per nomor baris */
  const [overrides, setOverrides] = useState<Record<number, string>>({});

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err" | "info"; text: string } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [copied, setCopied] = useState(false);

  const wbRef = useRef<XLSX.WorkBook | null>(null);

  /* ---------------- load file terakhir dari localStorage ---------------- */
  useEffect(() => {
    const saved = bacaLocalStorage();
    if (saved) {
      setLast(saved);
      setRows(saved.rows);
      setSheetNames(saved.sheetNames || [saved.sheetName]);
      setActiveSheet(saved.sheetName);
      setDataStartRow(saved.dataStartRow || 6);
      setFileName(saved.fileName);
      setUploadedAt(saved.uploadedAt);
      setMsg({
        kind: "info",
        text: `Memuat file terakhir: ${saved.fileName} — ${saved.sheetName} (${saved.rows.length} baris).`,
      });
    }
  }, []);

  /* ---------------- simpan rules & options ---------------- */
  useEffect(() => {
    saveRules(rules);
  }, [rules]);

  useEffect(() => {
    saveOptions(opts);
  }, [opts]);

  /* ---------------- hasil konversi ---------------- */
  const results = useMemo(() => {
    return rows.map((r) => {
      const res = konversiKeterangan(r.raw, rules, opts);
      const manual = overrides[r.rowNumber];
      return {
        rowNumber: r.rowNumber,
        date: r.date,
        raw: r.raw,
        auto: res.output,
        out: manual !== undefined ? manual : res.output,
        edited: manual !== undefined,
      };
    });
  }, [rows, rules, opts, overrides]);

  /** kolom J selaras: index 0 = baris dataStartRow, baris kosong ikut dikosongkan */
  const columnJ = useMemo(() => {
    if (!results.length) return [] as string[];
    const maxRow = results[results.length - 1].rowNumber;
    const map = new Map<number, string>();
    results.forEach((r) => map.set(r.rowNumber, r.out));
    const arr: string[] = [];
    for (let rn = dataStartRow; rn <= maxRow; rn++) arr.push(map.get(rn) ?? "");
    return arr;
  }, [results, dataStartRow]);

  const jumlahBerubah = results.filter((r) => r.auto !== r.raw.trim()).length;

  /* ---------------- upload ---------------- */
  const handleFile = useCallback(
    async (file: File) => {
      setBusy(true);
      setMsg(null);
      try {
        const buf = await file.arrayBuffer();
        // simpan konten file asli (base64) supaya download bisa mengembalikan file persis aslinya
        let base64 = "";
        try {
          const bytes = new Uint8Array(buf);
          let bin = "";
          const CH = 0x8000;
          for (let i = 0; i < bytes.length; i += CH) {
            bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CH)));
          }
          base64 = btoa(bin);
        } catch {
          base64 = "";
        }
        const wb = XLSX.read(buf, { type: "array", cellDates: false });
        wbRef.current = wb;

        const names = wb.SheetNames.slice();
        if (!names.length) throw new Error("File tidak punya sheet.");

        const sheet = names[0];

        // parse SEMUA sheet supaya pindah sheet tetap bisa setelah halaman di-reload
        const sheetData: Record<string, SheetData> = {};
        for (const n of names) sheetData[n] = parseSheet(wb, n);

        const first = sheetData[sheet];
        const { rows: parsed, dataStartRow: startRow } = first;
        if (!parsed.length) throw new Error(`Sheet "${sheet}" tidak berisi kolom Keterangan.`);

        const now = new Date().toISOString();
        const payload: LastFile = {
          fileName: file.name,
          sheetName: sheet,
          uploadedAt: now,
          sheetNames: names,
          dataStartRow: startRow,
          rows: parsed,
          sheetData,
          base64,
        };

        // file lama otomatis diganti (hanya 1 file yang disimpan)
        try {
          localStorage.setItem(LAST_KEY, JSON.stringify(payload));
        } catch {
          setMsg({ kind: "err", text: "Peringatan: file terlalu besar untuk disimpan permanen di browser. Data tetap bisa dipakai selama tab ini terbuka." });
        }

        setLast(payload);
        setRows(parsed);
        setSheetNames(names);
        setActiveSheet(sheet);
        setDataStartRow(startRow);
        setFileName(file.name);
        setUploadedAt(now);
        setOverrides({});
        setMsg({ kind: "ok", text: `${file.name} — sheet "${sheet}" dimuat: ${parsed.length} baris keterangan.` });
      } catch (e) {
        const err = e as Error;
        setMsg({ kind: "err", text: `Gagal membaca file: ${err.message}` });
      } finally {
        setBusy(false);
        if (fileRef.current) fileRef.current.value = "";
      }
    },
    []
  );

  const gantiSheet = useCallback(
    (name: string) => {
      // 1) pakai hasil parse yang sudah tersimpan (tetap jalan setelah reload)
      const cached = last?.sheetData?.[name];

      // 2) fallback: kalau workbook asli masih di memori, parse ulang
      let parsed: SrcRow[] = [];
      let startRow = 6;
      if (cached) {
        parsed = cached.rows;
        startRow = cached.dataStartRow;
      } else if (wbRef.current) {
        const r = parseSheet(wbRef.current, name);
        parsed = r.rows;
        startRow = r.dataStartRow;
      } else {
        setMsg({
          kind: "err",
          text: `Sheet "${name}" belum tersimpan. Upload ulang file untuk membuka sheet ini.`,
        });
        return;
      }

      const sheetData: Record<string, SheetData> = {
        ...(last?.sheetData ?? {}),
        [name]: { rows: parsed, dataStartRow: startRow },
      };

      const payload: LastFile = {
        fileName,
        sheetName: name,
        uploadedAt: uploadedAt || new Date().toISOString(),
        sheetNames,
        dataStartRow: startRow,
        rows: parsed,
        sheetData,
        base64: last?.base64,
      };
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify(payload));
      } catch {
        /* abaikan */
      }
      setLast(payload);
      setActiveSheet(name);
      setRows(parsed);
      setDataStartRow(startRow);
      setOverrides({});
      setMsg({ kind: "ok", text: `Sheet "${name}": ${parsed.length} baris.` });
    },
    [fileName, sheetNames, uploadedAt, last]
  );

  const hapusFile = useCallback(() => {
    localStorage.removeItem(LAST_KEY);
    wbRef.current = null;
    setLast(null);
    setRows([]);
    setSheetNames([]);
    setActiveSheet("");
    setFileName("");
    setUploadedAt("");
    setOverrides({});
    setMsg({ kind: "info", text: "File terakhir dihapus. Tidak ada data tersimpan." });
  }, []);

  /* ---------------- aksi ---------------- */
  const salinKolom = useCallback(async () => {
    if (!columnJ.length) return;
    const text = columnJ.join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }, [columnJ]);

  const unduhXlsx = useCallback(() => {
    if (!results.length) return;
    const base = (fileName || "konversi").replace(/\.(xlsx|xls|csv)$/i, "");

    // ---- jalur A: punya file asli (base64) -> salin persis, tulis hasil ke kolom J ----
    if (last?.base64) {
      let u8: Uint8Array;
      try {
        const bin = atob(last.base64);
        u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      } catch {
        setMsg({ kind: "err", text: "Data file asli rusak. Upload ulang file lalu coba download lagi." });
        return;
      }
      try {
        // baca dari byte file asli — tanpa cellStyles agar ukuran file hasil wajar (data tetap utuh)
        const wb = XLSX.read(u8, { type: "array", cellStyles: false, cellDates: false });
        const CELLSTYLE = XLSX.utils;
        const sheetNames = wb.SheetNames.slice();
        for (const sn of sheetNames) {
          const ws = wb.Sheets[sn];
          if (!ws) continue;
          const sd = last.sheetData?.[sn];
          if (!sd) continue;
          // hasil konversi per nomor baris (out = hasil, atau sudah diedit manual)
          const outMap = new Map<number, string>();
          results.forEach((rr) => outMap.set(rr.rowNumber, rr.out));
          // tulis hasil konversi ke kolom J (index 9)
          for (const s of sd.rows) {
            const ridx = s.rowNumber - 1; // 0-based
            const text = overrides[s.rowNumber] ?? outMap.get(s.rowNumber) ?? s.raw;
            const ref = CELLSTYLE.encode_cell({ r: ridx, c: 9 });
            if (ws[ref]) {
              // biarkan style sel J asli; timpa nilai saja
              const orig = ws[ref];
              const nv =
                String(text ?? "").trim() === ""
                  ? ""
                  : { t: "s", v: text ?? "", w: text ?? "" };
              if (nv === "") {
                ws[ref] = orig && orig.s ? { t: "z", s: orig.s } : { t: "z" };
              } else {
                ws[ref] = { ...nv, s: orig?.s };
              }
            } else {
              // buat sel J baru tanpa style
              ws[ref] =
                String(text ?? "").trim() === ""
                  ? { t: "z" }
                  : { t: "s", v: text ?? "", w: text ?? "" };
            }
          }
        }
        const fname = last.fileName && /\.[a-z0-9]{2,4}$/i.test(last.fileName) ? last.fileName : `${base}.xlsx`;
        XLSX.writeFile(wb, fname);
        setMsg({ kind: "ok", text: `File asli "${fname}" diunduh — kolom J sudah terisi hasil konversi.` });
      } catch (e) {
        const err = e as Error;
        setMsg({ kind: "err", text: `Gagal menyusun ulang file: ${err.message}` });
      }
      return;
    }

    // ---- jalur B: tanpa file asli (misal upload CSV) -> hasil sederhana ----
    const aoa: (string | number)[][] = [["Keterangan Asli", "Hasil Konversi"]];
    results.forEach((r) => aoa.push([r.raw, r.out]));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 55 }, { wch: 45 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "HASIL");
    XLSX.writeFile(wb, `${base}_${activeSheet || "sheet"}_HASIL.xlsx`);
    setMsg({ kind: "ok", text: "File hasil diunduh (CSV tidak punya file asli untuk disalin)." });
  }, [results, fileName, activeSheet, last, overrides]);

  /* ---------------- edit rules ---------------- */
  const updateRule = (id: string, patch: Partial<KonversiRule>) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const tambahRule = () => setRules((prev) => [...prev, buatRuleBaru()]);

  const hapusRule = (id: string) => setRules((prev) => prev.filter((r) => r.id !== id || r.locked));

  /* ---------------- render ---------------- */
  return (
    <div className="p-4">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h1 className="text-lg font-semibold text-left">Konversi Rekening Koran</h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <FiUpload size={15} />
            {busy ? "Membaca…" : last ? "Upload file baru" : "Upload Excel"}
          </button>
          {last && (
            <button
              onClick={hapusFile}
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
              title="Hapus file terakhir"
            >
              <FiTrash2 size={15} /> Hapus
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-500 text-left mb-3">
        Keterangan kolom <b>C</b> dibaca otomatis, hasilnya siap ditempel ke kolom <b>J</b>. Hanya{" "}
        <b>satu file</b> yang disimpan — upload berikutnya otomatis menggantikan yang lama.
      </p>

      {/* notifikasi */}
      {msg && (
        <div
          className={`mb-3 flex items-start gap-2 rounded border px-3 py-2 text-xs text-left ${
            msg.kind === "ok"
              ? "border-green-300 bg-green-50 text-green-800"
              : msg.kind === "err"
              ? "border-red-300 bg-red-50 text-red-800"
              : "border-blue-300 bg-blue-50 text-blue-800"
          }`}
        >
          {msg.kind === "err" ? <FiAlertTriangle size={14} className="mt-0.5" /> : msg.kind === "ok" ? <FiCheck size={14} className="mt-0.5" /> : <FiInfo size={14} className="mt-0.5" />}
          <span>{msg.text}</span>
        </div>
      )}

      {!rows.length && (
        <div className="border-2 border-dashed rounded-lg p-10 text-center text-gray-400">
          <FiUpload size={28} className="mx-auto mb-2" />
          <div className="text-sm">Belum ada file. Klik “Upload Excel” untuk mulai.</div>
          <div className="text-xs mt-1">Format: rekening koran BCA (.xlsx / .xls / .csv)</div>
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* info file + sheet */}
          <div className="flex flex-wrap items-end gap-3 mb-3 border rounded-lg p-3 bg-gray-50">
            <div className="text-xs text-left">
              <div className="text-gray-500">File aktif</div>
              <div className="font-medium">{fileName}</div>
              <div className="text-gray-400">
                {uploadedAt ? new Date(uploadedAt).toLocaleString("id-ID") : "-"}
              </div>
            </div>

            {sheetNames.length > 0 && (
              <div className="text-xs text-left">
                <div className="text-gray-500 mb-0.5">Sheet</div>
                <select
                  value={activeSheet}
                  onChange={(e) => gantiSheet(e.target.value)}
                  className="border rounded px-2 py-1 bg-white text-sm"
                  disabled={!wbRef.current && !last?.sheetData && sheetNames.length > 1}
                >
                  {sheetNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="text-xs text-left">
              <div className="text-gray-500">Baris</div>
              <div className="font-medium">{results.length}</div>
            </div>
            <div className="text-xs text-left">
              <div className="text-gray-500">Kolom J mulai</div>
              <div className="font-medium">J{dataStartRow}</div>
            </div>
            <div className="text-xs text-left">
              <div className="text-gray-500">Berubah</div>
              <div className="font-medium">{jumlahBerubah}</div>
            </div>
            <div className="text-xs text-left">
              <div className="text-gray-500">Edit manual</div>
              <div className="font-medium">{Object.keys(overrides).length}</div>
            </div>

            <div className="ml-auto flex flex-wrap gap-2">
              <button
                onClick={salinKolom}
                className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600 text-white rounded text-sm hover:bg-emerald-700"
                title={`Tempel mulai sel J${dataStartRow}`}
              >
                {copied ? <FiCheck size={15} /> : <FiCopy size={15} />}
                {copied ? "Tersalin!" : `Salin kolom J (mulai J${dataStartRow})`}
              </button>
              <button
                onClick={unduhXlsx}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 text-white rounded text-sm hover:bg-gray-800"
              >
                <FiDownload size={15} /> Unduh XLSX
              </button>
              {Object.keys(overrides).length > 0 && (
                <button
                  onClick={() => setOverrides({})}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white border rounded text-sm hover:bg-gray-100"
                  title="Batalkan semua edit manual"
                >
                  <FiRefreshCw size={15} /> Reset edit
                </button>
              )}
              <button
                onClick={() => setShowRules((v) => !v)}
                className="flex items-center gap-2 px-3 py-1.5 bg-white border rounded text-sm hover:bg-gray-100"
              >
                Kriteria konversi
              </button>
            </div>
          </div>

          {/* panel kriteria */}
          {showRules && (
            <div className="border rounded-lg p-3 mb-3 bg-white text-left">
              <div className="text-sm font-semibold mb-1">Kriteria konversi</div>
              <p className="text-[11px] text-gray-500 mb-3">
                Atur baris mana yang dibuang dari keterangan. Centang kriteria yang ingin
                dipakai — perubahan langsung terlihat di kolom hasil. Simpan otomatis di browser.
              </p>

              <div className="flex flex-wrap gap-4 mb-3 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={opts.buangNamaLawan}
                    onChange={(e) => setOpts({ ...opts, buangNamaLawan: e.target.checked })}
                  />
                  Buang baris terakhir (nama lawan)
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={opts.rapatkanSpasi}
                    onChange={(e) => setOpts({ ...opts, rapatkanSpasi: e.target.checked })}
                  />
                  Rapatkan spasi ganda
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={opts.gabungTransfer}
                    onChange={(e) => setOpts({ ...opts, gabungTransfer: e.target.checked })}
                  />
                  Gabung “TRANSFER KE xxx” + nama
                </label>
              </div>

              <div className="space-y-2">
                {rules.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2 text-xs border rounded px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={(e) => updateRule(r.id, { enabled: e.target.checked })}
                      title="Aktif"
                    />
                    <select
                      value={r.kind}
                      onChange={(e) => updateRule(r.id, { kind: e.target.value as KonversiRule["kind"] })}
                      disabled={r.locked}
                      className="border rounded px-1 py-0.5"
                    >
                      <option value="buangBaris">Buang baris yang mengandung tulisan…</option>
                      <option value="buangPrefix">Hapus kata di depan (prefix)…</option>
                    </select>
                    <input
                      value={r.pattern}
                      onChange={(e) => updateRule(r.id, { pattern: e.target.value })}
                      disabled={r.locked}
                      placeholder={r.kind === "buangBaris" ? "misal: PPU_6GKRBA00000000" : "misal: 70001/ , 19019/"}
                      className="border rounded px-2 py-0.5 flex-1 min-w-[200px] font-mono"
                    />
                    <input
                      value={r.keterangan ?? ""}
                      onChange={(e) => updateRule(r.id, { keterangan: e.target.value })}
                      placeholder="catatan (opsional)"
                      className="border rounded px-2 py-0.5 w-56"
                    />
                    {r.locked ? (
                      <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded">bawaan</span>
                    ) : (
                      <button
                        onClick={() => hapusRule(r.id)}
                        className="text-red-600 hover:text-red-800 px-1"
                        title="Hapus kriteria"
                      >
                        <FiTrash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-2 flex items-center gap-2">
                <button
                  onClick={tambahRule}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700"
                >
                  <FiPlus size={13} /> Tambah kriteria
                </button>
                <button
                  onClick={() => {
                    setRules(loadRules());
                    setOpts(loadOptions());
                  }}
                  className="px-2.5 py-1 border rounded text-xs hover:bg-gray-50"
                >
                  Muat ulang tersimpan
                </button>
                <span className="text-[11px] text-gray-400">
                  Kriteria & opsi tersimpan otomatis di browser ini.
                </span>
              </div>
            </div>
          )}

          {/* tabel hasil */}
          <div className="overflow-x-auto border rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-2 py-2 w-14 text-left">Baris</th>
                  <th className="px-2 py-2 w-24 text-left">Tanggal</th>
                  <th className="px-2 py-2 text-left">Keterangan Asli (C)</th>
                  <th className="px-2 py-2 w-[340px] text-left">Hasil Konversi (J)</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.rowNumber} className="border-t align-top">
                    <td className="px-2 py-1 text-gray-500">{r.rowNumber}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{r.date}</td>
                    <td className="px-2 py-1 whitespace-pre-wrap text-gray-600 max-w-[380px]">
                      {r.raw}
                    </td>
                    <td className="px-2 py-1">
                      <textarea
                        value={r.out}
                        rows={Math.min(4, Math.max(1, r.out.split("\n").length))}
                        onChange={(e) =>
                          setOverrides((prev) => ({ ...prev, [r.rowNumber]: e.target.value }))
                        }
                        className={`w-full border rounded px-2 py-1 text-xs whitespace-pre-wrap ${
                          r.edited ? "bg-amber-50 border-amber-300" : "bg-white"
                        }`}
                      />
                    </td>
                  </tr>
                ))}
                {results.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-4 text-gray-400">
                      Tidak ada baris keterangan pada sheet ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-gray-400 mt-2 text-left">
            Kotak kuning = sudah diedit manual. Baris kosong di kolom J ikut dikosongkan agar hasil
            tempel tetap sejajar.
          </p>
        </>
      )}
    </div>
  );
}
