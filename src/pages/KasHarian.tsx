// src/pages/KasHarian.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import SearchableSelect from "../components/common/SearchableSelect";
import MoneyInput from "../components/common/MoneyInput";
import { FiEdit, FiTrash2, FiPlus, FiX, FiDownload, FiPrinter } from "react-icons/fi";
import { exportTableToExcel, type ColumnConfig } from "../utils/exportTableToExcel";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { DateRangePicker } from "react-date-range";
import { createPortal } from "react-dom";
import "react-date-range/dist/styles.css";
import "react-date-range/dist/theme/default.css";
import { insertWithAutoNomor } from "../lib/dbUtils"; // pastikan path sesuai
import { toWIBDateString, getWIBTimestampFromUTC, toWIBTimeString } from "../utils/time";
import type { KasRow } from "../utils/types";
import type { UangSakuFormData }  from "../components/forms/PopupUangSakuDriver";
import type { Range } from "react-date-range";
import PopupUangSakuDriver from "../components/forms/PopupUangSakuDriver";
import { requireActiveUserId } from "../lib/authUser";
import { getEntityContext, type EntityContext } from "../lib/entityContext";
import { hasAccess } from "../lib/hasAccess";


// === Fix TS: deklarasi properti custom untuk Window ===
declare global {
  interface Window {
    __extraCashOpnameHTML__?: string;
  }
}

//-- ambil user dari localstorage --
  interface CustomUser {
    id: string;
    name?: string;
    username?: string;
    role: string;        // nama role (bebas: admin, kasir, auditor, dll)
    access?: string[];   // hak akses menu
    entity_id: string;   // 🔴 KUNCI ENTITY
  }

// Tambahan untuk filter entity (khusus user pusat)
interface EntityRow {
  id: string;
  kode: string;
  nama: string;
  tipe: string;
}

interface JenisPotongan {
  id: string;
  nama: string;
  kategori: string;
  entity_id: string;
}

// --- helper untuk export excel ---
export const toDate = (v: unknown): Date | "" => {
  if (!v) return ""; // ⛔ null, undefined, empty string
  const d = new Date(v as string | number | Date);
  return isNaN(d.getTime()) ? "" : d;
};

// --- helper untuk normalisasi tanggal ---
const normalizeDate = (d: string | Date) => {
  const dateObj = new Date(d);
  return dateObj.toISOString().slice(0, 10); // YYYY-MM-DD
};

export default function KasHarian() {
  // Data
  const [data, setData] = useState<KasRow[]>([]);
  const [, setFiltered] = useState<KasRow[]>([]);
  const [dataWithSaldo, setDataWithSaldo] = useState<KasRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saldoAwalHistori, setSaldoAwalHistori] = useState(0);
  const editOriginalTanggalRef = useRef<string | null>(null);
  /** id baris dokumen yang sedang diedit — agar edit memperbarui baris yang ada, bukan menduplikasi.
   *  CATATAN: kas_harian.id adalah UUID (string), bukan angka. */
  const editDocRowIds = useRef<string[]>([]);
  const editOriginalRowRef = useRef<{
    tanggal: string | null;
    bukti_transaksi: string | null;
    nominal: number;
    jenis_transaksi: string | null;
  } | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  // Untuk Pop Up UangSakuDriver
  const [formSource, setFormSource] = useState<"kas_harian" | "uang_saku_driver">("kas_harian"); //edit tr uangsakudriver
  const [sjSearch, setSjSearch] = useState("");
  const [sjList] = useState<{ id?: number; no_surat_jalan: string }[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [entityCtx, setEntityCtx] = useState<EntityContext | null>(null);
  const [customUser, setCustomUser] = useState<CustomUser | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(true); // ✅ baru

  const [entities, setEntities] = useState<EntityRow[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<string | null>(null);

  const [drivers, setDrivers] = useState<string[]>([]);

  // ==================== AKSES ==================
  const [canEditKas, setCanEditKas] = useState(false);
  const [canDeleteKas, setCanDeleteKas] = useState(false);
  const [canBulkDeleteKas, setCanBulkDeleteKas] = useState(false);

  useEffect(() => {
    if (!customUser) return; // 🔥 WAJIB nunggu user siap

    const loadAccess = async () => {
      const edit = await hasAccess("kas_harian.edit");
      const del = await hasAccess("kas_harian.delete");
      const bulk = await hasAccess("kas_harian.bulk_delete");

      setCanEditKas(edit);
      setCanDeleteKas(del);
      setCanBulkDeleteKas(bulk);
    };

    loadAccess();
  }, [customUser]);

  // === AMBIL USER LOGIN DARI LOCALSTORAGE ===
  useEffect(() => {
    const storedUser = localStorage.getItem("custom_user");
    if (!storedUser) {
      console.warn("❌ Tidak ada custom_user di localStorage");
      setLoadingCtx(false);
      return;
    }

    try {
      const parsed = JSON.parse(storedUser);
      setCustomUser(parsed);

      getEntityContext(parsed.entity_id)
        .then((ctx) => {
          setEntityCtx(ctx);
          setLoadingCtx(false);
        })
        .catch((err) => {
          console.error("❌ Gagal ambil entity context:", err);
          setLoadingCtx(false);
        });
    } catch (err) {
      console.error("❌ JSON parse gagal:", err);
      setLoadingCtx(false);
    }
  }, []);

  // 🔑 FETCH DATA SETELAH ENTITY CONTEXT SIAP (WAJIB)
  useEffect(() => {
    if (!entityCtx?.entity_id) return;

    fetchData();
  }, [entityCtx?.entity_id]);

    // =====================================================
  // 🔑 AMBIL SALDO AWAL HISTORI DARI VIEW (SUMBER KEBENARAN)
  // =====================================================
  const fetchSaldoAwalHistori = async (startDate: string): Promise<number> => {
    
    let query = supabase
      .from("v_kas_saldo_fisik_harian")
      .select("tanggal, saldo_akhir, entity_id")
      .lt("tanggal", startDate)
      .order("tanggal", { ascending: false })
      .limit(1);

    if (entityCtx) {
      if (entityCtx.tipe === "pusat") {
        // kalau pusat → pakai selectedEntity kalau ada
        const targetEntity = selectedEntity ?? entityCtx.entity_id;
        query = query.eq("entity_id", targetEntity);
      } else {
        // kalau outlet → pakai entity outlet sendiri
        query = query.eq("entity_id", entityCtx.entity_id);
      }
    }

    const { data, error } = await query;

    if (error || !data || data.length === 0) return 0;

    return Number(data[0].saldo_akhir);
  };

  // ===============================
// 🔁 HITUNG ULANG SALDO BERJALAN
// ===============================
/** Urutkan baris dalam satu dokumen (No Bukti).
 *  Baris lama sering punya `urutan` NULL → fallback ke waktu lalu created_at. */
function sortBarisDokumen(
  a: { urutan?: unknown; waktu?: string | null; created_at?: string | null },
  b: { urutan?: unknown; waktu?: string | null; created_at?: string | null }
): number {
  const keyA = `${String(Number(a.urutan ?? 0)).padStart(6, "0")}|${a.waktu ?? ""}|${a.created_at ?? ""}`;
  const keyB = `${String(Number(b.urutan ?? 0)).padStart(6, "0")}|${b.waktu ?? ""}|${b.created_at ?? ""}`;
  return keyA.localeCompare(keyB);
}

function injectSaldoKeData(
  rows: KasRow[],
  saldoAwal: number
): KasRow[] {
  let runningSaldo = saldoAwal;

  return rows.map((r) => {
    const nominal = Number(r.nominal) || 0;

    if (r.jenis_transaksi === "debet") {
      runningSaldo += nominal;
    } else if (r.jenis_transaksi === "kredit") {
      runningSaldo -= nominal;
    }

    return {
      ...r,
      saldo_akhir: runningSaldo, // 🔴 OVERRIDE TOTAL
    };
  });
}


  const handleSelectSj = (sj: { no_surat_jalan: string }) => {
    setSjSearch(sj.no_surat_jalan);
    setShowDropdown(false);
  };
  
  // =====================================================
  // 🔑 FETCH DATA SETELAH ENTITY USER SIAP (WAJIB)
  // =====================================================
  useEffect(() => {
    if (!entityCtx?.entity_id) return;

    fetchData();
    loadDrivers();
    loadJenisPotongan();

    if (entityCtx.tipe === "pusat") {
      fetchEntities(); // ✅ ambil daftar entity kalau user pusat
    }
  }, [entityCtx?.entity_id, selectedEntity]);


  // Search & Filter
  const [filterBy, setFilterBy] = useState<
    "bukti_transaksi" | "waktu" | "keterangan" | "nominal" | "user_id" | "updated_at"
  >("bukti_transaksi");
  const [q, setQ] = useState("");

  const [range, setRange] = useState<Range[]>([
    {
      startDate: new Date(),
      endDate: new Date(),
      key: "selection",
    },
  ]);

  // Fetch data hanya rentang tanggal terpilih (hemat egress Supabase).
  // Saldo awal tetap dari view v_kas_saldo_fisik_harian, saldo berjalan
  // dihitung dari baris rentang ini saja -> hasil identik dengan fetch semua.
  const fetchData = async () => {
    try {
      setLoading(true);

      if (!entityCtx?.entity_id) {
        console.warn("❌ fetchData dipanggil tanpa entityCtx");
        return;
      }

      const startStr = toWIBDateString(range[0].startDate ?? new Date());
      const endStr = toWIBDateString(range[0].endDate ?? new Date());

      const pageSize = 1000;
      let allRows: KasRow[] = [];
      let from = 0;
      let to = pageSize - 1;
      let hasMore = true;

      while (hasMore) {
        let query = supabase
          .from("kas_harian")
          .select("*")
          .order("tanggal", { ascending: true })
          .order("waktu", { ascending: true })
          .order("urutan", { ascending: true })
          .gte("tanggal", startStr)
          .lte("tanggal", endStr)
          .range(from, to);

        // 🔐 FILTER ENTITY
        if (entityCtx.tipe === "pusat") {
          const targetEntity = selectedEntity ?? entityCtx.entity_id;
          query = query.eq("entity_id", targetEntity);
        } else {
          query = query.eq("entity_id", entityCtx.entity_id);
        }

        const { data: rows, error } = await query;
        if (error) throw error;

        if (rows && rows.length > 0) {
          allRows = [...allRows, ...(rows as KasRow[])];
          from += pageSize;
          to += pageSize;
          hasMore = rows.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      setData(allRows);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert("Gagal ambil data kas: " + message);
    } finally {
      setLoading(false);
    }
  };

  // Rentang tanggal berubah -> ambil ulang hanya rentang itu
  useEffect(() => {
    if (!entityCtx?.entity_id) return;
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  // === Fetch all entities for filter (user pusat) ===
  const fetchEntities = async () => {
    const { data, error } = await supabase
      .from("entities")
      .select("id, kode, nama, tipe")
      .order("nama", { ascending: true });

    if (error) {
      console.error("❌ Gagal ambil daftar entities:", error.message);
    } else {
      setEntities(data as EntityRow[]);
    }
  };

  //=== Fetch data on mount or when entity changes ===
  useEffect(() => {
    if (!customUser?.entity_id) return;

    const processData = async () => {
      const startStr = toWIBDateString(range[0].startDate ?? new Date());

      const saldoAwal = await fetchSaldoAwalHistori(startStr);
      setSaldoAwalHistori(saldoAwal);

    };

    processData();
  }, [data, range, q, filterBy, customUser?.entity_id]);

  //==function loaddrivers ==//
  async function loadDrivers() {
    if (!entityCtx?.entity_id) return;

    const { data, error } = await supabase
      .from("driver")
      .select("nama")
      .eq("status", "AKTIF")
      .order("nama", { ascending: true });

    if (error) {
      console.error("Error load driver:", error);
      return;
    }

    const uniqueDrivers = Array.from(
      new Set(
        (data || [])
          .map((d) => (d.nama || "").trim())
          .filter(Boolean)
      )
    );

    setDrivers(uniqueDrivers);
  }


  const [jenisPotonganList, setJenisPotonganList] = useState<JenisPotongan[]>([]);
  
    async function loadJenisPotongan() {
      if (!entityCtx?.entity_id) return;
  
      const { data, error } = await supabase
        .from("jenis_potongan")
        .select("id, nama, kategori, entity_id")
        .order("nama");
  
      if (error) {
        console.error("Error jenis potongan:", error);
        return;
      }
  
      // Jenis potongan master hanya ada di PUSAT: deduplikasi per nama,
      // utamakan milik entity sendiri (outlet tidak lagi kosong).
      const perNama = new Map<string, JenisPotongan>();
      for (const j of (data || []) as (JenisPotongan & { entity_id?: string })[]) {
        const kunci = (j.nama || "").trim().toLowerCase();
        const ada = perNama.get(kunci) as (JenisPotongan & { entity_id?: string }) | undefined;
        if (!ada || j.entity_id === entityCtx.entity_id) perNama.set(kunci, j);
      }
      setJenisPotonganList([...perNama.values()]);
    }

// Filter + inject saldo (FINAL & BENAR)
useEffect(() => {
  const processData = async () => {
    const startStr = toWIBDateString(range[0].startDate ?? new Date());
    const endStr   = toWIBDateString(range[0].endDate ?? new Date());

    // 🔑 SALDO AWAL HISTORI → DARI VIEW
    const saldoAwal = await fetchSaldoAwalHistori(startStr);
    setSaldoAwalHistori(saldoAwal);

    // 1️⃣ Urutkan data (tanpa hitung saldo) — jaga urutan baris dalam No Bukti yang sama
    const sorted = [...data].sort((a, b) => {
      const tA = new Date(`${a.tanggal} ${a.waktu ?? "00:00:00"}`).getTime();
      const tB = new Date(`${b.tanggal} ${b.waktu ?? "00:00:00"}`).getTime();
      if (tA !== tB) return tA - tB;
      const uA = Number(a.urutan ?? 0);
      const uB = Number(b.urutan ?? 0);
      if (uA !== uB) return uA - uB;
      return String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));
    });

    // 2️⃣ Filter rentang tanggal
    const startTime = new Date(`${startStr} 00:00:00`);
    const endTime   = new Date(`${endStr} 23:59:59`);

    let filtered = sorted.filter((r) => {
      const dt = new Date(`${r.tanggal} ${r.waktu ?? "00:00:00"}`);
      return dt >= startTime && dt <= endTime;
    });

    // 3️⃣ Filter keyword
    const keyword = q.toLowerCase().trim();
    if (keyword) {
      filtered = filtered.filter((r) => {
        switch (filterBy) {
          case "bukti_transaksi":
            return r.bukti_transaksi?.toLowerCase().includes(keyword);
          case "waktu":
            return r.created_at?.toLowerCase().includes(keyword);
          case "keterangan":
            return r.keterangan?.toLowerCase().includes(keyword);
          case "nominal":
            return String(r.nominal ?? "").toLowerCase().includes(keyword);
          case "user_id":
            return (r.user_id ?? "").toLowerCase().includes(keyword);
          case "updated_at":
            return (r.updated_at ?? "").toLowerCase().includes(keyword);
          default:
            return true;
        }
      });
    }

    // 4️⃣ HITUNG SALDO BERJALAN (JANGAN PAKAI saldo_akhir DB)
    const recalculated = injectSaldoKeData(filtered, saldoAwal);

    // 5️⃣ Set state
    setFiltered(filtered);
    setDataWithSaldo(recalculated);
    setCurrentPage(1);
  };

  processData();
}, [data, q, filterBy, range, customUser?.entity_id]);


  // Modal form
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<"add_debet" | "add_kredit" | "edit">("add_debet");
  const defaultForm: Partial<KasRow> = {
    waktu: "new Date().toTimeString().slice(0, 8)",
    bukti_transaksi: "",
    keterangan: "",
    jenis_transaksi: "debet",
    nominal: 0,
    user_id: null,
    sumber_id: null,
    sumber_tabel: null,
    driver: "",
    kategori: "",
  };
  const [formData, setFormData] = useState<Partial<KasRow>>(defaultForm);

  //-- baris transaksi manual (kas tanpa sumber) --
  interface ManualLine {
    key: string;
    keterangan: string;
    nominal: number;
    account_id: string;
    urutan?: number;
  }
  const [manualLines, setManualLines] = useState<ManualLine[]>([]);
  const [coaList, setCoaList] = useState<Array<{ id: string; code: string; name: string }>>([]);

  const coaOptions = useMemo(
    () =>
      coaList.map((c) => ({
        value: c.id,
        label: `${c.code} ${c.name}`,
        searchText: `${c.code} ${c.name}`,
      })),
    [coaList]
  );

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("accounts")
        .select("id, code, name")
        .eq("is_active", true)
        .eq("is_posting", true)
        .order("code");
      setCoaList((data ?? []) as Array<{ id: string; code: string; name: string }>);
    })();
  }, []);

  const resetManualLines = () =>
    setManualLines([
      { key: String(Date.now()), keterangan: "", nominal: 0, account_id: "" },
    ]);

  const setManualLine = (key: string, patch: Partial<ManualLine>) =>
    setManualLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l))
    );

  //-- untuk uangsakudriver --
  const defaultUangSakuForm: UangSakuFormData = {
    id: 0,
    sumber_id: 0,
    tanggal: "",
    waktu: "",
    no_uang_saku: "",
    no_surat_jalan: "",
    tanggal_berangkat: "",
    tanggal_kembali: "",
    driver: "",
    crew: "",
    no_polisi: "",
    kode_unit: "",
    kode_rute: "",
    bbm: 0,
    uang_makan: 0,
    parkir: 0,
    jumlah: 0,
    kartu_etoll: "",
    jenis_transaksi: "debet",
    user_id: "",
    keterangan: "",
  };

  const [formUangSaku, setFormUangSaku] = useState<UangSakuFormData>(defaultUangSakuForm);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);

  // Selection
  const [selected, setSelected] = useState<string[]>([]);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  
  // Pagination logic
  const totalPages = 1; // karena semua data ditampilkan pada 1 halaman
  const paginatedData = dataWithSaldo;

  /** id baris pertama (urutan terkecil) per dokumen = satu-satunya tempat tombol Edit/Hapus.
   *  Satu bukti transaksi = satu dokumen, walau isinya banyak baris.
   *  Catatan: kas_harian.id = UUID string; baris lama sering `urutan` NULL → fallback waktu/created_at. */
  const docLeadIds = useMemo(() => {
    const lead = new Map<string, { id: string; sortKey: string }>();
    for (const r of dataWithSaldo) {
      const key = `${r.bukti_transaksi ?? ""}|${String(r.tanggal ?? "").slice(0, 10)}`;
      const sortKey = `${String(Number(r.urutan ?? 0)).padStart(6, "0")}|${r.waktu ?? ""}|${r.created_at ?? ""}`;
      const cur = lead.get(key);
      if (!cur || sortKey < cur.sortKey) lead.set(key, { id: String(r.id), sortKey });
    }
    return new Set<string>(Array.from(lead.values()).map((v) => v.id));
  }, [dataWithSaldo]);

  // Popup Cash Opname
  const [showCashOpname, setShowCashOpname] = useState(false);

  // Data Cash Opname
  const [cashOpnameRows, setCashOpnameRows] = useState([
    { nominal: 100000, qty: "" },
    { nominal: 50000, qty: "" },
    { nominal: 20000, qty: "" },
    { nominal: 10000, qty: "" },
    { nominal: 5000, qty: "" },
    { nominal: 2000, qty: "" },
    { nominal: 1000, qty: "" },
    { nominal: 500, qty: "" },
  ]);


  //-- Reset form Cash Opname --
  const resetCashOpname = () => {
    setCashOpnameRows([
      { nominal: 100000, qty: "" },
      { nominal: 50000, qty: "" },
      { nominal: 20000, qty: "" },
      { nominal: 10000, qty: "" },
      { nominal: 5000, qty: "" },
      { nominal: 2000, qty: "" },
      { nominal: 1000, qty: "" },
      { nominal: 500, qty: "" },
    ]);
    
    setBrankas("");
    setCheckerName("");
  };

  const [brankas, setBrankas] = useState("")
  const [checkerName, setCheckerName] = useState(""); // nama pemeriksa
  const [pendingPrintRange, setPendingPrintRange] = useState<{ start: Date; end: Date } | null>(null);

  // select all checkbox behavior
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < paginatedData.length;
    }
  }, [selected, paginatedData]);

  const handleSelectAll = () => {
    if (selected.length === paginatedData.length) setSelected([]);
    else setSelected(paginatedData.map((p) => String(p.id)));
  };

  const handleSelect = (id: string) =>
  setSelected((prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
  );

  // Bersihkan jurnal legacy per-id (untuk baris lama yang dulu memakai skip_journal = true)
  const cleanupLegacySourceJournals = async (kasIds: string[]) => {
    if (kasIds.length === 0) return;
    const { data: oldJ } = await supabase
      .from("journals")
      .select("id")
      .eq("source_type", "KAS_HARIAN")
      .in("source_id", kasIds);
    const oldIds = (oldJ ?? []).map((j) => j.id);
    if (oldIds.length > 0) {
      await supabase.from("journal_details").delete().in("journal_id", oldIds);
      await supabase.from("journals").delete().in("id", oldIds);
    }
  };

  // Delete selected
  const handleDeleteSelected = async () => {
    if (!canBulkDeleteKas) {
      alert("❌ Anda tidak punya akses hapus data terpilih");
      return;
    }
    try {
      if (selected.length === 0) {
        alert("Pilih data terlebih dahulu!");
        return;
      }

      if (!confirm(`Yakin ingin hapus ${selected.length} data terpilih?`)) return;

      const kasIds = selected;

      const { error } = await supabase
        .from("kas_harian")
        .delete()
        .in("id", kasIds);

      if (error) {
        alert("❌ Gagal hapus kas_harian: " + error.message);
      } else {
        await cleanupLegacySourceJournals(kasIds.map(String));
        alert("✅ Data terpilih berhasil dihapus.");
        setSelected([]);
        fetchData();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert("❌ Gagal hapus: " + message);
    }
  };

  // Export Excel (Set Manual sesuai frontend)
  const handleExportExcel = () => {
    if (!entityCtx) {
      alert("Entity belum tersedia.");
      return;
    }

    const columns: ColumnConfig[] = [
    { label: "Tanggal", key: "tanggal", type: "date", format: toDate, formatString: "dd/mm/yyyy" },
    { label: "Waktu", key: "waktu" },
    { label: "No Bukti", key: "bukti_transaksi" },
    { label: "Keterangan", key: "keterangan" },
    {
      label: "Debet",
      key: "nominal",
      type: "currency",
      format: (v: unknown, r?: Record<string, unknown>) => r?.jenis_transaksi === "debet" ? v : ""
    },
    {
      label: "Kredit",
      key: "nominal",
      type: "currency",
      format: (v: unknown, r?: Record<string, unknown>) => r?.jenis_transaksi === "kredit" ? v : ""
    },
    { label: "Saldo", key: "saldo_akhir", type: "currency" },
    { label: "Created At", key: "created_at", type: "date", format: toDate, formatString: "dd/mm/yyyy hh:mm:ss" },
    { label: "User ID", key: "user_id" },
    { label: "Updated At", key: "updated_at", type: "date", format: toDate, formatString: "dd/mm/yyyy hh:mm:ss" },
  ];

    // ============================
    // Nama file berdasarkan Date Range
    // ============================
    const start = range[0]?.startDate ?? new Date();
    const end = range[0]?.endDate ?? new Date();

    const startDay = format(start, "dd");
    const endDay = format(end, "dd");
    const month = format(end, "MMMM", { locale: id });
    const year = format(end, "yy");

    // ============================
    // Nama file berdasarkan Entity + Date Range
    // ============================

    const targetEntityId =
      entityCtx.tipe === "pusat"
        ? selectedEntity ?? entityCtx.entity_id
        : entityCtx.entity_id;

    const exportEntity = entities.find(
      (ent) => ent.id === targetEntityId
    );

    const entityLabel =
      exportEntity?.kode ||
      entityCtx.kode ||
      "Entity";

    const exportFilename =
      `KasHarian ${entityLabel} ${startDay}-${endDay} ${month} ${year}.xlsx`;

    exportTableToExcel(dataWithSaldo, {
      filename: exportFilename,
      sheetName: "Kas Harian",
      columns,
      prependRows: [
        { keterangan: "Saldo Awal", saldo_akhir: saldoAwalHistori }
      ],
      appendRows: [
        {
          keterangan: "Saldo Akhir",
          saldo_akhir:
            dataWithSaldo.length > 0
              ? dataWithSaldo.at(-1)?.saldo_akhir
              : saldoAwalHistori
        }
      ]
    });
  };

  // ganti seluruh handlePrint dengan ini
  const handlePrint = (startDate: Date, endDate: Date) => {
    const table = document.querySelector("table");
    if (!table) return alert("Tabel tidak ditemukan!");

    const clonedTable = table.cloneNode(true) as HTMLElement;

    const removeColumns = (tableEl: HTMLElement) => {
      const ths = Array.from(tableEl.querySelectorAll("thead th"));
      const removeIndexes: number[] = [];

      ths.forEach((th, i) => {
        const text = (th.textContent || "").toLowerCase().trim();
        const hasCheckbox = !!th.querySelector("input[type='checkbox']");
        if (hasCheckbox || text === "aksi" || text === "jenis" || text === "waktu" || text === "user id" || text === "updated at") {
          removeIndexes.push(i);
        }
      });

      tableEl.querySelectorAll("tr").forEach((tr) => {
        removeIndexes.sort((a, b) => b - a).forEach((idx) => {
          tr.children[idx]?.remove();
        });
      });
    };
    removeColumns(clonedTable);

    let dateRange = "Date range tidak tersedia";
    try {
      if (startDate && endDate) {
        dateRange = `${format(startDate, "dd MMM yy")} - ${format(endDate, "dd MMM yy")}`;
      }
    } catch {}

    const htmlContent = `
        <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Print Kas Harian</title>
          <style>
            @page { size: A4 portrait; margin: 6mm; }
            html, body {
              margin: 0;
              padding: 0;
              font-family: Arial, Helvetica, sans-serif;
              color: #000;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed; /* penting agar width kolom dipatuhi */
              line-height: 1 !important;
              overflow-wrap: anywhere !important;
              word-break: keep-all !important;
            }

            /* 🧩 Atur proporsi kolom */
            table colgroup col:nth-child(1) { width: 12%; }   /* tanggal */
            table colgroup col:nth-child(2) { width: 12%; }   /* no bukti */
            table colgroup col:nth-child(3) { width: 50%; }  /* keterangan */
            table colgroup col:nth-child(4) { width: 12%; }  /* debet */
            table colgroup col:nth-child(5) { width: 12%; }  /* kredit */
            table colgroup col:nth-child(6) { width: 12%; }  /* saldo */

            thead th {
              border: 1px solid #000 !important;
              padding: 2px 4px !important;
              background: #fff !important;
              color: #000 !important;
              font-weight: bold !important;
              text-align: center !important;
              font-size: 12px !important;
              line-height: 1 !important;
            }

            table td {
              border: 1px solid #000 !important;
              padding: 2px 4px !important;
              line-height: 1 !important;
              vertical-align: middle !important;
              font-size: 12px !important;
              text-align: center !important;
            }

            td.tengah, th.tengah { text-align: center !important; }
            td.kanan, th.kanan { text-align: right !important; }
            td.text-left, th.text-left, td.keterangan { text-align: left !important; }

            td.kanan { white-space: nowrap; }

            button, input[type="checkbox"], .no-print { display: none !important; }

            tbody tr:nth-child(even) td { background: #fafafa !important; }

            h2 {
              text-align: center;
              margin: 4px 0 6px 0;
              font-size: 16px;
            }

            .daterange {
              margin: 0 0 6px 4px;
              font-size: 12px;
              font-style: italic;
            }
          </style>
        </head>
        <body>
          <h2>Kas Harian</h2>
          <div class="daterange">Date range : ${dateRange}</div>
          <table>
            <colgroup>
              <col /><col /><col /><col /><col /><col />
            </colgroup>
          ${clonedTable.innerHTML}
        </table>

        ${window.__extraCashOpnameHTML__ ?? ""}
      `;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return alert("Popup diblokir!");

    const finalHTML = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Cetak Kas Harian</title>
          <style>
            @page { size: A4 portrait; margin: 6mm; }
            body { font-family: Arial; }
            table { width: 100%; border-collapse: collapse; table-layout: fixed; }
            th, td { border: 1px solid #000; padding: 2px 4px; font-size: 12px; }
          </style>
        </head>
        <body>${htmlContent}</body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(finalHTML);
    printWindow.document.close();

    window.__extraCashOpnameHTML__ = undefined; // reset

    printWindow.onload = () => {
      printWindow.focus();
      setTimeout(() => printWindow.print(), 300);
    };
  };

  //--- Print with Cash Opname ---
  const handlePrintWithCashOpname = () => {
    if (!pendingPrintRange) return;

    // === hitung total fisik cash opname ===
    const totalFisik = cashOpnameRows.reduce(
      (sum, r) => sum + r.nominal * (Number(r.qty) || 0),
      0
    );

    // pastikan saldoAkhir tidak null
    const rawSaldoAkhir =
      dataWithSaldo.length > 0
        ? dataWithSaldo[dataWithSaldo.length - 1].saldo_akhir
        : saldoAwalHistori;

    const saldoAkhir = rawSaldoAkhir ?? 0;

    // KONVERSI BRANKAS dari input (yang sudah diformat 1.000.000)
    const brankasValue = Number(brankas.replace(/[^\d]/g, "")) || 0;

    // hitung selisih
    const selisih = saldoAkhir - totalFisik - brankasValue;

    const toNumber = (val: string | number | null) =>
      Number(String(val).replace(/[^\d]/g, "")) || 0;

    const extraContent = `
      <div style="margin-top:20px; display:flex; justify-content:space-between;">
        <div style="text-align:center; width:45%;">
          Dibuat Oleh:<br><br><br><br><br>
          Kasir<br>${customUser?.name || ""}
        </div>
        <div style="text-align:center; width:45%;">
          Diperiksa Oleh:<br><br><br><br><br>
          Accounting
        </div>

        <div style="width:41%;">
          <table style="width:100%; border-collapse:collapse;" border="1">
            <tr><th colspan="3">CASH OPNAME</th></tr>
            <tr><th colspan="3">${new Date().toLocaleDateString("id-ID")}</th></tr>
            <tr><th colspan="2">Saldo Akhir</th><th>${saldoAkhir.toLocaleString("id-ID")}</th></tr>
            ${cashOpnameRows
              .map(
                r => `
                  <tr>
                    <td>${r.nominal.toLocaleString("id-ID")}</td>
                    <td>${r.qty}</td>
                    <td>${(r.nominal * Number(r.qty || 0)).toLocaleString("id-ID")}</td>
                  </tr>`
              )
              .join("")}
            <tr><th colspan="2">Jumlah Fisik</th><th>${totalFisik.toLocaleString("id-ID")}</th></tr>
           <tr>
            <th colspan="2">Brankas</th>
            <th>${toNumber(brankas).toLocaleString("id-ID")}</th>
          </tr>
            <tr><th colspan="2">Selisih</th><th>${selisih.toLocaleString("id-ID")}</th></tr>
          </table>
        </div>
      </div>

      <div style="margin-top:10px; text-align:right;">
        Check Cash Opname Oleh:<br><br><br><br><br>
        ${checkerName || " "}
      </div>
    `;

    // simpan ke window untuk digunakan handlePrint
    window.__extraCashOpnameHTML__ = extraContent;

    resetCashOpname();
    setShowCashOpname(false);

    handlePrint(pendingPrintRange.start, pendingPrintRange.end);
  };

  // Open form for Kas Masuk / Keluar
  const openForm = (mode: "add_debet" | "add_kredit", row?: KasRow) => {
    setFormSource("kas_harian"); // ✅ reset sumber form
    setFormMode(mode);

    const now = new Date();
    const todayStr =
      now.getFullYear() +
      "-" +
      String(now.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(now.getDate()).padStart(2, "0");
    const timeStr = now.toTimeString().split(" ")[0]; // 'HH:MM:SS'

    if (row) {
      setFormData({
        ...row,
        tanggal: row.tanggal || todayStr,
        waktu: row.waktu || timeStr,
      });
    } else {
      setFormData({
        tanggal: todayStr,
        waktu: timeStr,
        jenis_transaksi: mode === "add_debet" ? "debet" : "kredit",
        bukti_transaksi: "",
        keterangan: "",
        nominal: 0,
        user_id: null,
      });
      resetManualLines();
    }

    setShowForm(true);
  };

  const [isSaving, setIsSaving] = useState(false);

  // Save form (insert only)
  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);

    try {
      // Kas tanpa sumber (tidak pilih "Khusus Jaminan & Piutang Driver")
      // → total diambil dari BARIS AKUN LAWAN, bukan dari field Nominal
      // (field Nominal sengaja tidak dirender di mode ini).
      // Karena itu hitung total manual DULU, baru validasi tanggal & nominal.
      const isManual = !formData.kategori;
      let nominal = Number(formData.nominal) || 0;

      if (isManual) {
        const nonEmpty = manualLines.filter((l) => Number(l.nominal) > 0);
        if (nonEmpty.length === 0) {
          alert("Minimal satu baris transaksi dengan nominal wajib diisi.");
          return;
        }
        for (const l of nonEmpty) {
          if (!l.account_id) {
            alert("Setiap baris dengan nominal harus memilih akun lawan.");
            return;
          }
        }
        nominal = nonEmpty.reduce((s, l) => s + (Number(l.nominal) || 0), 0);
      }

      if (!formData.tanggal || !nominal) {
        alert("Tanggal dan Nominal wajib diisi.");
        return;
      }

      // 1️⃣ Tentukan entity target
      const targetEntity =
        entityCtx?.tipe === "pusat" && selectedEntity
          ? selectedEntity
          : entityCtx?.entity_id;

      // 2️⃣ Ambil saldo awal (termasuk transaksi pada tanggal tsb)
      const { data: saldoRows, error: saldoError } = await supabase
        .from("v_kas_saldo_fisik_harian")
        .select("tanggal, saldo_akhir, entity_id")
        .lte("tanggal", String(formData.tanggal))
        .eq("entity_id", targetEntity!)
        .order("tanggal", { ascending: false })
        .limit(1);

      if (saldoError) throw saldoError;
      let saldoAwal = saldoRows?.[0]?.saldo_akhir ?? 0;

      // Saat EDIT, kembalikan pengaruh transaksi lama yang masih ikut
      // terhitung dalam saldo di atas, agar nominal TIDAK dihitung ganda
      // (mis. kas keluar yang hanya diedit keterangannya tidak jadi minus).
      if (formMode === "edit" && formData.id) {
        const origSnap = editOriginalRowRef.current;
        const orig = origSnap?.tanggal ?? editOriginalTanggalRef.current;
        const inWindow =
          !orig || String(orig).slice(0, 10) <= String(formData.tanggal).slice(0, 10);
        if (inWindow) {
          // Satu dokumen bisa berisi banyak baris → kembalikan TOTAL seluruh baris dokumen,
          // bukan hanya baris yang diklik.
          const docRowsOld = data.filter(
            (r) =>
              r.bukti_transaksi === origSnap?.bukti_transaksi &&
              String(r.tanggal).slice(0, 10) === String(origSnap?.tanggal).slice(0, 10)
          );
          const totalOld =
            docRowsOld.length > 0
              ? docRowsOld.reduce((s, r) => s + Math.abs(Number(r.nominal) || 0), 0)
              : Math.abs(origSnap ? origSnap.nominal : Number(formData.nominal) || 0);
          const oldIsDebet = (origSnap?.jenis_transaksi ?? formData.jenis_transaksi) === "debet";
          saldoAwal = oldIsDebet ? saldoAwal - totalOld : saldoAwal + totalOld;
        }
      }

      // 3️⃣ Hitung saldo akhir
      const isDebet =
        formMode === "add_debet" ||
        (formMode === "edit" && formData.jenis_transaksi === "debet");

      const saldoAkhir = isDebet ? saldoAwal + nominal : saldoAwal - nominal;

      // 4️⃣ Cegah saldo minus
      if (saldoAkhir < 0) {
        alert("❌ Transaksi tidak bisa disimpan karena saldo akan menjadi minus!");
        return;
      }

      interface KasHarianPayload {
        tanggal: string;
        waktu: string;
        bukti_transaksi: string;
        keterangan: string;
        jenis_transaksi: "debet" | "kredit";
        nominal: number;
        saldo_awal: number;
        saldo_akhir: number;
        user_id: string | null;
        sumber_tabel: string | null;
        sumber_id: number | null;
        urutan?: number;
        created_at?: string;
        updated_at: string;
        entity_id?: string | null;
        driver?: string | null;
        kategori?: string | null;
        skip_journal?: boolean;
      }

      const activeUserId = requireActiveUserId(customUser?.id);
      if (!activeUserId) return;

      const payloadTanggal = normalizeDate(formData.tanggal);
      const payloadWaktu = formData.waktu ?? "00:00:00";
      const nonEmptyLines = isManual
        ? manualLines.filter((l) => Number(l.nominal) > 0 && l.account_id)
        : [];

      // 5️⃣ Tentukan prefix No Bukti
      let outletPrefix = isDebet ? "BM-" : "BK-";
      if (entityCtx?.tipe === "outlet") {
        outletPrefix = `${entityCtx.kode}-${outletPrefix}`;
      } else {
        const targetId = selectedEntity ?? entityCtx?.entity_id;
        if (targetId !== entityCtx?.entity_id) {
          const ent = entities.find((e) => e.id === targetId);
          outletPrefix = ent?.kode ? `${ent.kode}-${isDebet ? "BM-" : "BK-"}` : outletPrefix;
        }
      }

      // 6️⃣ Insert atau Update
      let buktiNomor = formData.bukti_transaksi?.trim() || "";

      if (formMode !== "edit") {
        if (isManual) {
          // === MODE MANUAL (Kas Masuk / Kas Keluar tanpa kategori):
          //     Simpan TERPISAH per baris transaksi di kas_harian (1 baris per item),
          //     dengan No Bukti dokumen yang sama dan 1 jurnal dokumen terpadu. ===
          if (!buktiNomor) {
            const genRes = await insertWithAutoNomor({
              table: "kas_harian",
              prefix: outletPrefix,
              data: {},
              nomorField: "bukti_transaksi",
              tanggal: payloadTanggal,
              previewOnly: true,
            });
            if (!genRes.success || !genRes.nomor) {
              throw new Error(genRes.error || "Gagal membuat No Bukti otomatis");
            }
            buktiNomor = genRes.nomor;
          } else {
            buktiNomor = `${outletPrefix}${buktiNomor}`;
          }

          const baseMs = Date.now();
          let runningSaldo = saldoAwal;
          const kasRowsToInsert: KasHarianPayload[] = nonEmptyLines.map((line, idx) => {
            const lineNom = Number(line.nominal) || 0;
            const rowSaldoAwal = runningSaldo;
            runningSaldo = isDebet ? runningSaldo + lineNom : runningSaldo - lineNom;
            const rowIso = new Date(baseMs + idx).toISOString();
            return {
              tanggal: payloadTanggal,
              waktu: payloadWaktu,
              bukti_transaksi: buktiNomor,
              keterangan: line.keterangan.trim(),
              jenis_transaksi: isDebet ? "debet" : "kredit",
              nominal: lineNom,
              saldo_awal: rowSaldoAwal,
              saldo_akhir: runningSaldo,
              user_id: activeUserId,
              sumber_tabel: null,
              sumber_id: null,
              urutan: idx + 1,
              created_at: rowIso,
              updated_at: rowIso,
              entity_id: targetEntity ?? null,
              driver: null,
              kategori: null,
              skip_journal: false,
            };
          });

          const { data: insertedRows, error: insErr } = await supabase
            .from("kas_harian")
            .insert(kasRowsToInsert)
            .select("id, urutan");
          if (insErr) throw insErr;

          const sortedInserted = [...(insertedRows ?? [])].sort(
            (a, b) => Number(a.urutan ?? 0) - Number(b.urutan ?? 0)
          );

          const detailPayloads = sortedInserted.map((ins, idx) => ({
            kas_harian_id: ins.id,
            keterangan: nonEmptyLines[idx].keterangan.trim() || null,
            nominal: Number(nonEmptyLines[idx].nominal),
            account_id: nonEmptyLines[idx].account_id,
            entity_id: targetEntity ?? null,
          }));

          if (detailPayloads.length > 0) {
            const { error: detErr } = await supabase
              .from("kas_harian_detail")
              .insert(detailPayloads);
            if (detErr) throw detErr;
          }

          const { error: rpcErr } = await supabase.rpc("_rebuild_kas_doc_journal", {
            p_bukti: buktiNomor,
            p_tanggal: payloadTanggal,
            p_entity: targetEntity ?? null,
          });
          if (rpcErr) throw new Error("Gagal posting jurnal: " + rpcErr.message);

          alert(`✅ Data berhasil disimpan\nNo Bukti: ${buktiNomor}`);
        } else {
          // === MODE KATEGORI (Khusus Jaminan & Piutang Driver): 1 baris ===
          const payload: KasHarianPayload = {
            tanggal: payloadTanggal,
            waktu: payloadWaktu,
            bukti_transaksi: buktiNomor,
            keterangan: formData.keterangan || "",
            jenis_transaksi: isDebet ? "debet" : "kredit",
            nominal,
            saldo_awal: saldoAwal,
            saldo_akhir: saldoAkhir,
            user_id: activeUserId,
            sumber_tabel: formData.sumber_tabel ?? null,
            sumber_id: formData.sumber_id ? Number(formData.sumber_id) : null,
            updated_at: new Date().toISOString(),
            entity_id: targetEntity ?? null,
            driver: formData.driver || null,
            kategori: formData.kategori || null,
            skip_journal: false,
          };

          if (!buktiNomor) {
            const result = await insertWithAutoNomor({
              table: "kas_harian",
              prefix: outletPrefix,
              data: payload as unknown as Record<string, unknown>,
              nomorField: "bukti_transaksi",
              tanggal: payloadTanggal,
            });
            if (!result.success) throw new Error(result.error);
            alert(`✅ Data berhasil disimpan\nNo Bukti: ${result.nomor}`);
          } else {
            buktiNomor = `${outletPrefix}${buktiNomor}`;
            payload.bukti_transaksi = buktiNomor;
            const { error: insertError } = await supabase.from("kas_harian").insert(payload);
            if (insertError) throw insertError;
            alert(`✅ Data berhasil disimpan\nNo Bukti: ${buktiNomor}`);
          }
        }
      } else if (formMode === "edit" && formData.id) {
        const origSnap = editOriginalRowRef.current;
        // bersihkan jurnal per-baris untuk SEMUA baris dokumen (bukan hanya yang diklik)
        const idsToCleanup =
          editDocRowIds.current.length > 0
            ? editDocRowIds.current
            : [String(formData.id)];
        await cleanupLegacySourceJournals(idsToCleanup);

        if (isManual) {
          // Dokumen = seluruh baris dengan No Bukti yang sama pada tanggal & entity sama.
          const docRows = data
            .filter(
              (r) =>
                r.bukti_transaksi === origSnap?.bukti_transaksi &&
                String(r.tanggal).slice(0, 10) === String(origSnap?.tanggal).slice(0, 10)
            )
            .sort(sortBarisDokumen);

          if (docRows.length === 0) docRows.push(...data.filter((r) => r.id === formData.id));

          const nowIso = new Date().toISOString();
          let runningSaldo = saldoAwal;
          const updatedIds: string[] = [];

          for (let i = 0; i < nonEmptyLines.length; i++) {
            const line = nonEmptyLines[i];
            const lineNom = Number(line.nominal) || 0;
            const rowSaldoAwal = runningSaldo;
            runningSaldo = isDebet ? runningSaldo + lineNom : runningSaldo - lineNom;

            const targetRow = docRows[i];

            const linePayload: KasHarianPayload = {
              tanggal: payloadTanggal,
              waktu: payloadWaktu,
              bukti_transaksi: buktiNomor,
              keterangan: line.keterangan.trim(),
              jenis_transaksi: isDebet ? "debet" : "kredit",
              nominal: lineNom,
              saldo_awal: rowSaldoAwal,
              saldo_akhir: runningSaldo,
              user_id: activeUserId,
              sumber_tabel: null,
              sumber_id: null,
              urutan: i + 1,
              updated_at: nowIso,
              entity_id: targetEntity ?? null,
              driver: null,
              kategori: null,
              skip_journal: false,
            };

            if (targetRow) {
              // baris dokumen sudah ada → perbarui (jangan insert baru, jangan duplikat)
              const { error: upLineErr } = await supabase
                .from("kas_harian")
                .update(linePayload)
                .eq("id", targetRow.id)
                .eq("entity_id", targetEntity);
              if (upLineErr) throw upLineErr;

              await supabase.from("kas_harian_detail").delete().eq("kas_harian_id", targetRow.id);
              const { error: detErr } = await supabase.from("kas_harian_detail").insert({
                kas_harian_id: targetRow.id,
                keterangan: line.keterangan.trim() || null,
                nominal: lineNom,
                account_id: line.account_id,
                entity_id: targetEntity ?? null,
              });
              if (detErr) throw detErr;
              updatedIds.push(String(targetRow.id));
            } else {
              // baris baru (dokumen bertambah) → insert dengan urutan lanjut
              const { data: insRow, error: insErr } = await supabase
                .from("kas_harian")
                .insert({ ...linePayload, created_at: nowIso })
                .select("id")
                .single();
              if (insErr) throw insErr;
              if (insRow?.id) {
                const { error: detErr } = await supabase.from("kas_harian_detail").insert({
                  kas_harian_id: insRow.id,
                  keterangan: line.keterangan.trim() || null,
                  nominal: lineNom,
                  account_id: line.account_id,
                  entity_id: targetEntity ?? null,
                });
                if (detErr) throw detErr;
                updatedIds.push(String(insRow.id));
              }
            }
          }

          // baris dokumen yang tidak lagi punya pasangan (dihapus user) → hapus
          const staleRows = docRows.filter((r) => !updatedIds.includes(String(r.id)));
          if (staleRows.length > 0) {
            const staleIds = staleRows.map((r) => r.id);
            await supabase.from("kas_harian_detail").delete().in("kas_harian_id", staleIds);
            const { error: delErr } = await supabase.from("kas_harian").delete().in("id", staleIds);
            if (delErr) throw delErr;
          }

          editDocRowIds.current = updatedIds;

          if (
            origSnap?.tanggal &&
            (origSnap.tanggal !== payloadTanggal ||
              (origSnap.bukti_transaksi ?? "") !== buktiNomor)
          ) {
            await supabase.rpc("_rebuild_kas_doc_journal", {
              p_bukti: origSnap.bukti_transaksi ?? "",
              p_tanggal: origSnap.tanggal,
              p_entity: targetEntity ?? null,
            });
          }

          const { error: rpcErr } = await supabase.rpc("_rebuild_kas_doc_journal", {
            p_bukti: buktiNomor,
            p_tanggal: payloadTanggal,
            p_entity: targetEntity ?? null,
          });
          if (rpcErr) throw new Error("Gagal posting jurnal: " + rpcErr.message);
        } else {
          await supabase.from("kas_harian_detail").delete().eq("kas_harian_id", formData.id);
          const updatePayload: KasHarianPayload = {
            tanggal: payloadTanggal,
            waktu: payloadWaktu,
            bukti_transaksi: buktiNomor,
            keterangan: formData.keterangan || "",
            jenis_transaksi: isDebet ? "debet" : "kredit",
            nominal,
            saldo_awal: saldoAwal,
            saldo_akhir: saldoAkhir,
            user_id: activeUserId,
            sumber_tabel: formData.sumber_tabel ?? null,
            sumber_id: formData.sumber_id ? Number(formData.sumber_id) : null,
            updated_at: new Date().toISOString(),
            entity_id: targetEntity ?? null,
            driver: formData.driver || null,
            kategori: formData.kategori || null,
            skip_journal: false,
          };

          const { error: upErr } = await supabase
            .from("kas_harian")
            .update(updatePayload)
            .eq("id", formData.id)
            .eq("entity_id", targetEntity);
          if (upErr) throw upErr;
        }

        alert("✅ Transaksi berhasil diupdate.");
      }

      setShowForm(false);
      setFormData(defaultForm);
      fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert("❌ Gagal simpan: " + message);
    } finally {
      setIsSaving(false);
    }
  };
  
  // --- Handler: Edit Kas yang berasal dari uang_saku_driver ---
  const handleEditKas = async (kasRow: KasRow) => {
    if (!canEditKas) {
      alert("❌ Anda tidak punya akses edit");
      return;
    }
    // ⛔ Blokir edit untuk transaksi dari premi_driver
    //if (kasRow.sumber_tabel === "premi_driver") {
      //alert("Silahkan edit di halaman premi driver.");
      //return;
    //}

    // 🔁 Edit untuk uang_saku_driver
    if (kasRow.sumber_tabel === "uang_saku_driver" && kasRow.sumber_id) {
      const { data, error } = await supabase
        .from("uang_saku_driver")
        .select("*")
        .eq("id", kasRow.sumber_id)
        .single();

      if (error || !data) {
        alert("❌ Data Uang Saku Driver tidak ditemukan.");
        return;
      }

      setFormUangSaku({
        ...data,
        id: kasRow.id,
        sumber_id: kasRow.sumber_id,
        sumber_tabel: kasRow.sumber_tabel,
        bukti_transaksi: kasRow.bukti_transaksi,
        jenis_transaksi: kasRow.jenis_transaksi,
        nominal: kasRow.nominal,
        user_id: kasRow.user_id ?? "",
        keterangan: kasRow.keterangan ?? "",
        tanggal: kasRow.tanggal,
        waktu: kasRow.waktu ?? "",
      });

      setFormMode("edit");
      setFormSource("uang_saku_driver");
      setShowForm(true);
      return;
    }

    // ✅ Edit transaksi kas_harian biasa — satu dokumen = satu No Bukti (bisa banyak baris)
    editOriginalTanggalRef.current = kasRow.tanggal?.slice(0, 10) ?? null;
    editOriginalRowRef.current = {
      tanggal: kasRow.tanggal?.slice(0, 10) ?? null,
      bukti_transaksi: kasRow.bukti_transaksi ?? null,
      nominal: Number(kasRow.nominal) || 0,
      jenis_transaksi: kasRow.jenis_transaksi ?? null,
    };

    // Kumpulkan SEMUA baris dokumen (No Bukti sama, tanggal sama) agar form edit
    // menampilkan data utuh satu bukti transaksi — bukan per baris.
    const docLines = data
      .filter(
        (r) =>
          r.bukti_transaksi === kasRow.bukti_transaksi &&
          String(r.tanggal).slice(0, 10) === String(kasRow.tanggal).slice(0, 10)
      )
      .sort((a, b) => Number(a.urutan ?? 0) - Number(b.urutan ?? 0));

    const docIds = docLines.map((r) => String(r.id));
    editDocRowIds.current = docIds;

    // Ambil detail akun lawan untuk semua baris dokumen sekaligus
    const { data: dets, error: detErr } = await supabase
      .from("kas_harian_detail")
      .select("kas_harian_id, keterangan, nominal, account_id")
      .in("kas_harian_id", docIds.length ? docIds : [String(kasRow.id)]);
    if (detErr) {
      console.warn("Gagal memuat detail akun lawan:", detErr.message);
    }

    const detailMap = new Map<string, { keterangan: string; nominal: number; account_id: string }>();
    (dets ?? []).forEach((d) => {
      detailMap.set(String(d.kas_harian_id), {
        keterangan: d.keterangan ?? "",
        nominal: Number(d.nominal) || 0,
        account_id: d.account_id ?? "",
      });
    });

    const linesFromDoc: ManualLine[] =
      docLines.length > 0
        ? docLines.map((r, idx) => {
            const det = detailMap.get(String(r.id));
            return {
              key: String(r.id),
              keterangan: det?.keterangan || r.keterangan || "",
              nominal: det?.nominal ?? (Number(r.nominal) || 0),
              account_id: det?.account_id || "",
              urutan: idx + 1,
            };
          })
        : [
            {
              key: String(kasRow.id),
              keterangan: kasRow.keterangan ?? "",
              nominal: Number(kasRow.nominal) || 0,
              account_id: "",
            },
          ];

    if (!kasRow.kategori) {
      setManualLines(linesFromDoc);
    }
    setFormData({ ...kasRow });
    setFormMode("edit");
    setFormSource("kas_harian");
    setShowForm(true);
  };

  // Handler TERBARU untuk hapus transaksi kas_harian biasa
  const handleDeleteKas = async (row: KasRow) => {
    if (!canDeleteKas) {
      alert("❌ Anda tidak punya akses hapus");
      return;
    }

    if (row.sumber_tabel && row.sumber_tabel !== "kas_harian") {
      alert("❌ Transaksi ini berasal dari tabel lain. Hapus dari halaman asalnya.");
      return;
    }

    // satu bukti transaksi = satu dokumen → hapus SEMUA barisnya sekaligus
    const docRows = data.filter(
      (r) =>
        r.bukti_transaksi === row.bukti_transaksi &&
        String(r.tanggal).slice(0, 10) === String(row.tanggal).slice(0, 10)
    );
    const ids = (docRows.length > 0 ? docRows : [row]).map((r) => r.id);

    const pesan =
      ids.length > 1
        ? `Dokumen ${row.bukti_transaksi} berisi ${ids.length} baris.\nYakin hapus SELURUH dokumen ini?`
        : "Yakin ingin hapus transaksi ini?";
    if (!confirm(pesan)) return;

    await supabase.from("kas_harian_detail").delete().in("kas_harian_id", ids);
    const { error } = await supabase.from("kas_harian").delete().in("id", ids);
    if (error) {
      alert("❌ Gagal hapus transaksi: " + error.message);
      return;
    }
    await cleanupLegacySourceJournals(ids.map(String));
    alert(
      ids.length > 1
        ? `✅ ${ids.length} baris dokumen ${row.bukti_transaksi} berhasil dihapus.`
        : "✅ Transaksi berhasil dihapus."
    );
    fetchData();
  };

  // --- Handler: Single Delete Kas dan sumbernya jika dari uang_saku_driver ---
  //const handleDeleteKas = async (kasRow: KasRow) => {
    //if (!confirm("Yakin ingin hapus transaksi ini?")) return;

    // 🔥 Jika sumber premi_driver, hapus semua baris kas_harian dengan bukti_transaksi yang sama
    //if (kasRow.sumber_tabel === "premi_driver" && kasRow.bukti_transaksi) {
      // 1️⃣ Ambil semua baris kas_harian dengan bukti_transaksi yang sama
      //const { data: relatedKas, error: fetchError } = await supabase
        //.from("kas_harian")
        //.select("id")
        //.eq("bukti_transaksi", kasRow.bukti_transaksi)
        //.in("sumber_tabel", ["premi_driver", "perpal", "potongan", "realisasi_saku_header", "realisasi_saku_sisa", "realisasi_saku_item"]);

      //if (fetchError) {
        //alert("❌ Gagal ambil transaksi terkait: " + fetchError.message);
        //return;
      //}

      //const kasIds = relatedKas?.map((row) => row.id) ?? [];

      // 2️⃣ Hapus semua baris kas_harian terkait
      //if (kasIds.length > 0) {
        //const { error: deleteKasError } = await supabase
          //.from("kas_harian")
          //.delete()
          //.in("id", kasIds);

        //if (deleteKasError) {
          //alert("❌ Gagal hapus kas_harian: " + deleteKasError.message);
          //return;
        //}
      //}

      // 3️⃣ Hapus baris premi_driver yang sesuai
      //const { error: deletePremiError } = await supabase
        //.from("premi_driver")
        //.delete()
        //.eq("no_premi_driver", kasRow.bukti_transaksi);

      //if (deletePremiError) {
        //alert("❌ Gagal hapus Premi Driver: " + deletePremiError.message);
        //return;
      //}

      //window.dispatchEvent(new Event("refresh-premi-driver"));
      //await fetchData(); // refresh kas_harian
      //return;
    //}

    // 🔥 Jika sumber uang_saku_driver, hapus baris terkait
    //if (kasRow.sumber_tabel === "uang_saku_driver" && kasRow.sumber_id) {
      //const { error: deleteSakuError } = await supabase
        //.from("uang_saku_driver")
        //.delete()
        //.eq("id", kasRow.sumber_id);

      //if (deleteSakuError) {
        //alert("❌ Gagal hapus Uang Saku Driver: " + deleteSakuError.message);
        //return;
      //}
    //}

    // ✅ Hapus baris kas_harian biasa
    //const { error: deleteKasError } = await supabase
     // .from("kas_harian")
     // .delete()
     // .eq("id", kasRow.id);

    //if (deleteKasError) {
     // alert("❌ Gagal hapus Kas Harian: " + deleteKasError.message);
    //} else {
     // await fetchData(); // refresh kas_harian
   // }
 // };

  // ESC untuk semua popup (form utama & cash opname)
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;

      // Tutup Cash Opname jika terbuka
      if (showCashOpname) {
        resetCashOpname();
        setShowCashOpname(false);
        return;
      }

      // Tutup Form Utama jika terbuka
      if (showForm) {
        setShowForm(false);
        setFormData(defaultForm);
        return;
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showCashOpname, showForm]);

  // formatting helper for display (ID locale)
  const fmt = (n: number | null | undefined) =>
    n === null || n === undefined || Number.isNaN(n) ? "" : Number(n).toLocaleString("id-ID");

    // Fungsi Date Picker
    const pickerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const [pickerStyle, setPickerStyle] = useState({ top: 0, left: 0 });

   useEffect(() => {
  if (showPicker && pickerRef.current && triggerRef.current) {
    // Hitung posisi datepicker relatif terhadap trigger
    const rect = triggerRef.current.getBoundingClientRect();
    setPickerStyle({
      top: rect.bottom + window.scrollY,
      left: rect.left + window.scrollX,
    });

    // Handler untuk klik di luar
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        pickerRef.current &&
        !pickerRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
        ) {
            setShowPicker(false);
        }
       }

    // Pasang listener
    document.addEventListener("mousedown", handleClickOutside);

    // Bersihkan saat unmount atau showPicker berubah
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
        };
    }
    }, [showPicker]);

    // ✅ Dengarkan event refresh dari PremiDriver
    useEffect(() => {
      const handleRefresh = () => {
        fetchData();
      };
      window.addEventListener("refresh-kas-harian", handleRefresh);
      return () => window.removeEventListener("refresh-kas-harian", handleRefresh);
    }, []);

  if (loadingCtx) {
      return <div className="p-4 text-gray-600">Memuat Data Cabang...</div>;
    }

  if (!customUser || !entityCtx) {
      return <div className="p-4 text-red-600">Entity atau user tidak valid</div>;
    }

  return (
    <div className="p-4 bg-white rounded shadow max-w-[1600px] mx-auto">
    
      {/* ================= HEADER ================= */}
      <div className="mb-4 flex flex-col gap-3">

        {/* BARIS 1 */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">

          {/* KIRI : DATE + SEARCH */}
          <div className="flex flex-wrap items-center gap-3">

            {/* DATE RANGE */}
            <div ref={triggerRef} className="flex items-center gap-2">
              <label className="font-semibold whitespace-nowrap">
                Date range:
              </label>

              <input
                type="text"
                readOnly
                value={
                  range[0]?.startDate && range[0]?.endDate
                    ? `${format(range[0].startDate,"dd-MM-yyyy",{locale:id})} - ${format(range[0].endDate,"dd-MM-yyyy",{locale:id})}`
                    : ""
                }
                onClick={() => setShowPicker(true)}
                className="border border-gray-300 rounded px-2 py-1 text-sm w-[210px] cursor-pointer"
              />

              {showPicker &&
                createPortal(
                  <div
                    ref={pickerRef}
                    className="z-50 shadow-lg border bg-white p-2"
                    style={{
                      position: "fixed",
                      top: pickerStyle.top,
                      left: pickerStyle.left,
                    }}
                  >
                    <DateRangePicker
                      className="custom-datepicker"
                      onChange={(ranges) => {
                        const selection = ranges.selection;
                        if (selection?.startDate && selection?.endDate) {
                          setRange([
                            {
                              ...selection,
                              key: "selection",
                            },
                          ]);
                        }
                      }}
                      moveRangeOnFirstSelection={false}
                      showMonthAndYearPickers={true}
                      staticRanges={[]}
                      inputRanges={[]}
                      months={1}
                      ranges={range}
                      direction="horizontal"
                      locale={id}
                      preventSnapRefocus={true}
                      calendarFocus="forwards"
                    />

                    <div className="flex justify-end mt-2 space-x-2">
                      <button
                        onClick={() => setShowPicker(false)}
                        className="px-3 py-1 bg-green-600 text-white rounded"
                      >
                        Apply
                      </button>

                      <button
                        onClick={() => setShowPicker(false)}
                        className="px-3 py-1 bg-gray-300 rounded"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>,
                  document.body
                )}
            </div>

            {/* SEARCH */}
            <div className="flex flex-wrap items-center gap-2">

              <select
                value={filterBy}
                onChange={(e)=>
                  setFilterBy(
                    e.target.value as
                      | "bukti_transaksi"
                      | "waktu"
                      | "keterangan"
                      | "user_id"
                      | "updated_at"
                  )
                }
                className="border rounded px-2 py-1"
              >
                <option value="bukti_transaksi">No Bukti</option>
                <option value="waktu">Waktu</option>
                <option value="keterangan">Keterangan</option>
                <option value="user_id">User Id</option>
                <option value="updated_at">Tanggal Update</option>
              </select>

              <input
                type="text"
                placeholder="Kata kunci..."
                value={q}
                onChange={(e)=>setQ(e.target.value)}
                className="border rounded px-2 py-1 w-[160px]"
              />

              <button
                onClick={()=>setCurrentPage(1)}
                className="bg-blue-600 text-white px-3 py-1 rounded"
              >
                Cari
              </button>

            </div>

          </div>

          {/* KANAN : BUTTON */}
          <div className="flex flex-wrap items-center gap-2 pr-8">

            <button
              onClick={()=>openForm("add_debet")}
              className="flex items-center gap-2 bg-green-600 text-white px-3 py-1 rounded"
            >
              <FiPlus/> Kas Masuk
            </button>

            <button
              onClick={()=>openForm("add_kredit")}
              className="flex items-center gap-2 bg-red-400 text-white px-3 py-1 rounded"
            >
              <FiPlus/> Kas Keluar
            </button>

            {canBulkDeleteKas && (
              <button
                onClick={handleDeleteSelected}
                className="bg-red-500 text-white px-3 py-1 rounded"
              >
                Hapus Terpilih
              </button>
            )}

            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 bg-blue-600 text-white px-3 py-1 rounded"
            >
              <FiDownload/> Export Excel
            </button>

            <button
              onClick={()=>{
                setPendingPrintRange({
                  start: range[0].startDate!,
                  end: range[0].endDate!,
                });
                setShowCashOpname(true);
              }}
              className="flex items-center gap-2 bg-orange-500 text-white px-3 py-1 rounded"
            >
              <FiPrinter/> Cetak
            </button>

          </div>
        </div>

        {/* BARIS 2 : FILTER OUTLET */}
        {entityCtx?.tipe === "pusat" && (
          <div className="flex flex-wrap items-center gap-2 border p-2 rounded bg-gray-100 w-fit">

            <label className="font-semibold">
              Filter Outlet:
            </label>

            <select
              value={selectedEntity ?? entityCtx.entity_id}
              onChange={(e)=>setSelectedEntity(e.target.value)}
              className="border rounded px-2 py-1"
            >
              {entities.map((ent)=>(
                <option key={ent.id} value={ent.id}>
                  {ent.kode} - {ent.nama}
                </option>
              ))}
            </select>

            <button
              onClick={fetchData}
              className="px-3 py-1 bg-blue-500 text-white rounded"
            >
              Refresh
            </button>

          </div>
        )}

        {/* Tabel */}
        <div className="w-full pr-8">
          <table className="w-full table-auto border border-gray-300 text-sm">
            <thead className="bg-gray-400 text-white">
              <tr>
                <th className="p-2 border text-center w-[40px]">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    disabled={!canBulkDeleteKas}
                    checked={
                      selected.length === paginatedData.length && paginatedData.length > 0
                    }
                    onChange={handleSelectAll}
                  />
                </th>
                <th className="border p-2 text-center w-[40px]">Aksi</th>
                <th className="border p-2 text-center w-[80px]">Tanggal</th>
                <th className="border p-2 text-center w-[70px]">Waktu</th>
                <th className="border p-2 text-center w-[120px]">No Bukti</th>
                <th className="border p-2 text-center">Keterangan</th>
                <th className="border p-2 text-center w-[50px]">Jenis</th>
                <th className="border p-2 text-center w-[90px]">Debet</th>
                <th className="border p-2 text-center w-[90px]">Kredit</th>
                <th className="border p-2 text-center w-[100px]">Saldo</th>
                <th className="border p-2 text-center w-[30px]">User Id</th>
                <th className="border p-2 text-center w-[130px]">Updated At</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="text-center py-3">
                    Memuat data...
                  </td>
                </tr>
              ) : (
                <>
                  {/* Baris Saldo Awal */}
                  <tr className="bg-gray-100 text-center border font-semibold">
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border text-center">Saldo Awal</td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border">{fmt(saldoAwalHistori)}</td>
                    <td className="p-2 border"></td>
                    <td className="p-2 border"></td>
                  </tr>

                  {/* Jika tidak ada data */}
                  {paginatedData.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="text-center py-3">
                        Tidak ada data.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {/* Baris Transaksi */}
                      {paginatedData.map((row) => (
                        <tr key={row.id} className="hover:bg-yellow-300 transition-all duration-150 text-center border">
                          <td className="p-2 border">
                            <input
                              type="checkbox"
                              disabled={!canBulkDeleteKas}
                              checked={selected.includes(String(row.id))}
                              onChange={() => handleSelect(String(row.id))}
                            />
                          </td>
                          <td className="text-center py-0 px-0">
                            <div className="flex justify-center gap-[0.5px]">
                              {(!row.sumber_tabel || row.sumber_tabel === "kas_harian") ? (
                                <>
                                  {/* Edit hanya di baris pertama dokumen (1 bukti = 1 dokumen) */}
                                  {canEditKas && docLeadIds.has(String(row.id)) && (
                                    <button
                                      onClick={() => handleEditKas(row)}
                                      className="text-blue-600 hover:text-blue-800 px-[5px]"
                                      title="Edit dokumen ini"
                                    >
                                      <FiEdit size={16} />
                                    </button>
                                  )}

                                  {canDeleteKas && docLeadIds.has(String(row.id)) && (
                                    <button
                                      onClick={() => handleDeleteKas(row)}
                                      className="text-red-600 hover:text-red-800 px-[5px]"
                                      title="Hapus dokumen ini"
                                    >
                                      <FiTrash2 size={16} />
                                    </button>
                                  )}
                                </>
                              ) : null}
                            </div>
                          </td>
                          <td className="tengah p-2 border">
                            {row.tanggal ? toWIBDateString(new Date(row.tanggal), "display") : ""}
                          </td>
                          <td className="tengah p-2 border">{row.waktu ? toWIBTimeString(row.waktu) : ""}</td>
                          <td className="tengah p-2 border">{row.bukti_transaksi}</td>
                          <td className="p-2 border text-left">{row.keterangan}</td>
                          <td className="p-2 border">{row.jenis_transaksi}</td>
                          <td className="kanan p-2 border">{row.jenis_transaksi === "debet" ? fmt(row.nominal) : ""}</td>
                          <td className="kanan p-2 border">{row.jenis_transaksi === "kredit" ? fmt(row.nominal) : ""}</td>
                          <td className="kanan p-2 border">{fmt(row.saldo_akhir)}</td>
                          <td className="tengah p-2 border">{row.user_id}</td>
                          <td className="tengah p-2 border">
                            {row.updated_at ? getWIBTimestampFromUTC(row.updated_at) : ""}
                          </td>
                        </tr>
                      ))}

                      {/* Baris Saldo Akhir */}
                      <tr className="bg-gray-100 text-center border font-semibold">
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border text-center">Saldo Akhir</td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border">
                          {fmt(
                            dataWithSaldo.length > 0
                              ? dataWithSaldo.at(-1)?.saldo_akhir
                              : saldoAwalHistori
                          )}
                        </td>
                        <td className="p-2 border"></td>
                        <td className="p-2 border"></td>
                      </tr>
                    </>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
        <div className="flex justify-center items-center mt-4 gap-2">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            ‹ Prev
          </button>
          <span>
            Halaman {currentPage} dari {totalPages || 1}
          </span>
        </div>
        )}

        {/* POPUP FORM */}
        {showForm && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-start pt-24 overflow-y-auto">
            <div className="bg-white w-full max-w-xl rounded-lg shadow-2xl p-6 relative mb-10">
              <button
                className="absolute top-3 right-3 text-gray-500 hover:text-gray-800"
                onClick={() => {
                  setShowForm(false);
                  setFormData(defaultForm);
                  setFormSource("kas_harian"); // reset sumber
                }}
              >
                <FiX size={22} />
              </button>

              <h2 className="text-2xl font-semibold mb-4 text-center">
                {formSource === "uang_saku_driver"
                  ? "Form Uang Saku Driver"
                  : formMode === "add_debet"
                  ? "Kas Masuk"
                  : formMode === "add_kredit"
                  ? "Kas Keluar"
                  : "Edit Transaksi"}
              </h2>

              {formSource === "uang_saku_driver" ? (
                <PopupUangSakuDriver
                  formData={formUangSaku}
                  setFormData={setFormUangSaku}
                  setShowForm={setShowForm}
                  defaultForm={defaultUangSakuForm}
                  setFormSource={setFormSource}
                  fetchData={fetchData} // ✅ kirim fungsi refresh
                  sjSearch={sjSearch}
                  setSjSearch={setSjSearch}
                  sjList={sjList}
                  showDropdown={showDropdown}
                  setShowDropdown={setShowDropdown}
                  highlightedIndex={highlightedIndex}
                  setHighlightedIndex={setHighlightedIndex}
                  handleSelectSj={handleSelectSj}
                />
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await handleSave();
                  }}
                  className="grid grid-cols-2 gap-4 pb-6"
                >
                  <div>
                    <label className="block mb-1 font-semibold">Tanggal</label>
                    <input
                      type="date"
                      name="tanggal"
                      value={formData.tanggal || ""}
                      onChange={(e) => setFormData({ ...formData, tanggal: e.target.value })}
                      onFocus={(e) => (e.target.showPicker ? e.target.showPicker() : null)}
                      className="w-full border rounded px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold">Waktu</label>
                    <input
                      type="time"
                      name="waktu"
                      value={formData.waktu || ""}
                      readOnly
                      className="w-full border rounded px-3 py-2 bg-gray-100 cursor-not-allowed"
                    />
                  </div>

                  {/* ===== JENIS & DRIVER (2 KOLOM) ===== */} 
                <div>
                  <label className="block mb-1 font-semibold">Khusus Jaminan & Piutang Driver</label>
                  <select
                    value={formData.kategori || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, kategori: e.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                  >
                    <option value="">Pilih Jenis</option>
                    {jenisPotonganList.map((j) => (
                      <option key={j.id} value={j.nama}>
                        {j.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block mb-1 font-semibold">Driver</label>
                  <select
                    value={formData.driver || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, driver: e.target.value })
                    }
                    className="w-full border rounded px-3 py-2"
                    disabled={!formData.kategori}
                  >
                    <option value="">Pilih Driver</option>
                    {drivers.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                  <div className="col-span-2">
                    <label className="block mb-1 font-semibold">No Bukti</label>
                    <input
                      type="text"
                      name="bukti_transaksi"
                      value={formData.bukti_transaksi || ""}
                      onChange={(e) => setFormData({ ...formData, bukti_transaksi: e.target.value })}
                      className="w-full border rounded px-3 py-2"
                    />
                  </div>

                  {/* Keterangan header hanya dipakai bila transaksi memiliki kategori
                      (bukan manual). Untuk transaksi tanpa sumber/kategori, keterangan
                      sudah ada per baris di bagian "Akun Lawan" — tidak perlu header
                      ganda, termasuk saat edit. */}
                  {formData.kategori && (
                    <div className="col-span-2">
                      <label className="block mb-1 font-semibold">Keterangan</label>
                      <input
                        type="text"
                        name="keterangan"
                        value={formData.keterangan || ""}
                        onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                  )}

                  {!formData.kategori && (
                    <div className="col-span-2">
                      <label className="block mb-1 font-semibold">
                        Akun Lawan (transaksi tanpa sumber)
                      </label>
                      <div className="space-y-3">
                        {manualLines.map((line) => (
                          <div
                            key={line.key}
                            className="border rounded-lg p-3 bg-gray-50 space-y-2"
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-semibold text-gray-500">
                                Baris {manualLines.findIndex((l) => l.key === line.key) + 1}
                              </span>
                              {manualLines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManualLines((prev) =>
                                      prev.filter((l) => l.key !== line.key)
                                    )
                                  }
                                  className="text-red-500 text-xs hover:text-red-700"
                                >
                                  ✕ hapus
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="Keterangan"
                                value={line.keterangan}
                                onChange={(e) =>
                                  setManualLine(line.key, {
                                    keterangan: e.target.value,
                                  })
                                }
                                className="w-full border rounded px-3 py-2"
                              />
                              <MoneyInput
                                value={line.nominal}
                                onCommit={(v) =>
                                  setManualLine(line.key, { nominal: v })
                                }
                                placeholder="Nominal"
                                className="w-full border rounded px-3 py-2 text-right"
                              />
                            </div>

                            <SearchableSelect
                              options={coaOptions}
                              value={line.account_id}
                              onChange={(v: string) =>
                                setManualLine(line.key, { account_id: v })
                              }
                              placeholder="Cari akun lawan…"
                            />
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setManualLines((prev) => [
                            ...prev,
                            {
                              key: String(Date.now()),
                              keterangan: "",
                              nominal: 0,
                              account_id: "",
                            },
                          ])
                        }
                        className="mt-3 inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
                      >
                        + Tambah Transaksi
                      </button>
                    </div>
                  )}

                  {formData.kategori ? (
                    <div>
                      <label className="block mb-1 font-semibold">Nominal</label>
                      <MoneyInput
                        value={Number(formData.nominal) || 0}
                        onCommit={(v) => setFormData({ ...formData, nominal: v })}
                        className="w-full border rounded px-3 py-2 text-right"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block mb-1 font-semibold text-gray-500">
                        Total Nominal (otomatis dari baris)
                      </label>
                      <div className="w-full border rounded px-3 py-2 text-right bg-gray-50">
                        {manualLines
                          .reduce((s, l) => s + (Number(l.nominal) || 0), 0)
                          .toLocaleString("id-ID")}
                      </div>
                    </div>
                  )}

                  <div className="col-span-2 flex justify-end gap-4 mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setFormData(defaultForm);
                        setFormSource("kas_harian");
                      }}
                      className="bg-red-400 text-white px-4 py-2 rounded hover:bg-red-500"
                    >
                      Batal
                    </button>
                    <button
                    type="submit"
                    disabled={isSaving}
                    className={`bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 ${
                      isSaving ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                  >
                    Simpan
                  </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {showCashOpname && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-white p-6 rounded shadow-lg w-[460px] max-h-[90vh] overflow-auto">

            <h2 className="text-xl font-bold mb-4">Input Cash Opname</h2>

            <table className="w-full mb-4 border">
              <thead>
                <tr className="bg-gray-200">
                  <th className="p-1 border">Nominal</th>
                  <th className="p-1 border">Qty</th>
                  <th className="p-1 border w-[100px]">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {cashOpnameRows.map((row, idx) => {
                  const qtyNum = Number(row.qty) || 0;
                  const jumlah = row.nominal * qtyNum;

                  return (
                    <tr key={idx}>
                      <td className="border p-1 text-right">
                        {row.nominal.toLocaleString("id-ID")}
                      </td>

                      <td className="border p-1">
                        <input
                          type="number"
                          className="w-full border p-1 bg-green-100 text-right"
                          value={row.qty}
                          placeholder="0"
                          onChange={(e) => {
                            const val = e.target.value;
                            setCashOpnameRows(prev => {
                              const copy = [...prev];
                              copy[idx].qty = val;
                              return copy;
                            });
                          }}
                        />
                      </td>

                      <td className="border p-1 text-right">
                        {jumlah > 0 ? jumlah.toLocaleString("id-ID") : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mb-3">
              <label className="block font-semibold">Brankas:</label>
              <input
                type="text"
                className="border p-1 w-full bg-green-100 text-right"
                value={brankas}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, "");
                  setBrankas(raw === "" ? "" : Number(raw).toLocaleString("id-ID"));
                }}
              />
            </div>

            <div className="mb-3">
              <label className="block font-semibold">Diperiksa oleh:</label>
              <input
                type="text"
                className="border p-1 w-full"
                value={checkerName}
                onChange={(e) => setCheckerName(e.target.value)}
                placeholder="Nama pemeriksa"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                className="px-3 py-1 bg-gray-300"
                onClick={() => {
                  resetCashOpname();
                  setShowCashOpname(false);
                }}
              >
                Batal
              </button>

              <button
                className="px-3 py-1 bg-blue-600 text-white"
                onClick={() => {
                  setShowCashOpname(false);
                  handlePrintWithCashOpname();
                }}
              >
                Simpan & Cetak
              </button>
            </div>
          </div>
        </div>
      )}

        {createPortal(
        <style>
          {`
          @media print {
            /* Pakai selector lebih spesifik untuk menimpa Tailwind */
            td.tengah, th.tengah {
              text-align: center !important;
            }
            td.kanan, th.kanan {
              text-align: right !important;
            }
            td.text-left, th.text-left {
              text-align: left !important;
            }

            table {
              border-collapse: collapse !important;
              width: 100% !important;
            }

            table th, table td {
              font-size: 12px !important;
              padding: 2px 4px !important;
              vertical-align: middle !important;
              border: 1px solid black !important;
              line-height: 1 !important;
            }

            /* Header tabel */
            table thead th {
              background: white !important;
              color: black !important;
              font-weight: bold !important;
              text-align: center !important;
            }

            /* Hapus kolom checkbox & aksi saat print */
            th:nth-child(1),
            td:nth-child(1),
            th:has(input[type="checkbox"]),
            td:has(input[type="checkbox"]),
            th:contains("Aksi"),
            td:contains("Aksi"),
            th:contains("Waktu"),
            td:contains("Waktu"),
            th:contains("User Id"),
            td:contains("User Id"),
            th:contains("Updated At"),
            td:contains("Updated At"),
            th:contains("Jenis"),
            td:contains("Jenis") {
              display: none !important;
            }
          }
          `}
        </style>,
        document.head
      )}
      </div>
    </div>
  );
}
