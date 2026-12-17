import { useRef, useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import {FiEdit, FiTrash2, FiPlus, FiX, FiDownload, FiPrinter} from "react-icons/fi";
import { exportTableToExcel } from "../utils/exportTableToExcel";
import { insertWithAutoNomor } from "../lib/dbUtils";
import { requireActiveUserId } from "../lib/authUser";
import { toDate } from "./SuratJalan";
import { getEntityContext, type EntityContext } from "../lib/entityContext";
import type { Range } from "react-date-range";
import { toWIBDateString } from "@/utils/time";
import { DateRangePicker } from "react-date-range";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { createPortal } from "react-dom";
import "react-date-range/dist/styles.css";
import "react-date-range/dist/theme/default.css";

export interface UangSakuData {
  id: number;
  tanggal: string;
  no_surat_jalan: string;
  tanggal_berangkat: string;
  tanggal_kembali: string;
  driver: string;
  crew: string;
  no_polisi: string;
  kode_unit: string;
  kode_rute: string;
  bbm: number;
  uang_makan: number;
  parkir: number;
  jumlah: number;
  kartu_etoll: string;
  no_uang_saku: string;
  id_kas_harian?: number | null;

  [key: string]: unknown; // ✅ tambahkan ini
}

interface CustomUser {
  id: string;
  name?: string;
  role: string;
  access?: string[];
  entity_id: string;
}

export default function UangSakuDriver() {
  const [data, setData] = useState<UangSakuData[]>([]);
  const [filtered, setFiltered] = useState<UangSakuData[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [kasHilangMap, setKasHilangMap] = useState<Record<number, boolean>>({}); // cegah dikasharian terhapus
  const [formData, setFormData] = useState<UangSakuData>({
    id: 0,
    tanggal: "",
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
    no_uang_saku: "",
    id_kas_harian: null,
  });

  const defaultFormData: UangSakuData= {
    id: 0,
    tanggal: "",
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
    no_uang_saku: "",
    id_kas_harian: null,
  };  

  // Context Entity
  const [entityCtx, setEntityCtx] = useState<EntityContext | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [entities, setEntities] = useState<{id:string; kode:string; nama:string; tipe:string}[]>([]);
  const [customUser, setCustomUser] = useState<CustomUser | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(true);
  
  // --- FETCH DAFTAR ENTITIES JIKA USER PUSAT ---
  const fetchEntities = async () => {
    if (!entityCtx?.entity_id) return; // ⛔ jangan query kalau belum siap
    const { data, error } = await supabase
      .from("entities")
      .select("id, kode, nama, tipe")
      .order("nama", { ascending: true });

    if (error) {
      console.error("❌ Gagal ambil daftar entities:", error.message);
    } else {
      setEntities(data as {id:string; kode:string; nama:string; tipe:string}[]);
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem("custom_user");
    if (!storedUser) {
      setLoadingCtx(false);
      return;
    }
    try {
      const parsed: CustomUser = JSON.parse(storedUser);
      setCustomUser(parsed);
      getEntityContext(parsed.entity_id)
        .then((ctx) => {
          setEntityCtx(ctx);
          setLoadingCtx(false);
        })
        .catch(() => setLoadingCtx(false));
    } catch {
      setLoadingCtx(false);
    }
  }, []);

  // Auto fetch data saat filter outlet berubah
  useEffect(() => {
    if (!entityCtx) return;

    fetchData();

    if (entityCtx.tipe === "pusat") {
      fetchEntities();
    }
  }, [selectedEntityId, entityCtx]);

  // Pagination
const [currentPage, setCurrentPage] = useState(1);
const itemsPerPage = 100;

// ================= DEFAULT DATE RANGE BULAN BERJALAN =================
const [range, setRange] = useState<Range[]>([
  {
    startDate: undefined,
    endDate: undefined,
    key: "selection",
  },
]);

const [showPicker, setShowPicker] = useState(false);
const triggerRef = useRef<HTMLDivElement | null>(null);
const pickerRef = useRef<HTMLDivElement | null>(null);

const [pickerStyle, setPickerStyle] = useState({
  top: 0,
  left: 0,
});

// ✅ AUTO CLOSE DATEPICKER SAAT KLIK DI LUAR
useEffect(() => {
  const handleClickOutside = (event: MouseEvent) => {
    const target = event.target as Node;

    if (
      showPicker &&
      pickerRef.current &&
      triggerRef.current &&
      !pickerRef.current.contains(target) &&
      !triggerRef.current.contains(target)
    ) {
      setShowPicker(false);
    }
  };

  document.addEventListener("mousedown", handleClickOutside);

  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, [showPicker]);

  // --- FETCH DATA ---
  const fetchData = async () => {
    
    setLoading(true);

    if (!entityCtx?.entity_id) {
      setLoading(false);
      return;
    }

    let query = supabase
      .from("uang_saku_driver")
      .select("*")
      .order("id", { ascending: false });

    if (entityCtx.tipe === "pusat") {
      if (selectedEntityId) {
        query = query.eq("entity_id", selectedEntityId);
      }
    } else {
      query = query.eq("entity_id", entityCtx.entity_id);
    }

    // Filter tanggal di server bila rentang dipilih; tanpa rentang
    // ambil 1000 terbaru saja (data lama lewat pemilih rentang tanggal).
    const fmtTgl = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const adaRentang = !!(range[0]?.startDate && range[0]?.endDate);
    if (adaRentang) {
      query = query
        .gte("tanggal", fmtTgl(range[0].startDate as Date))
        .lte("tanggal", fmtTgl(range[0].endDate as Date));
    }

    let allData: UangSakuData[] = [];
    let from = 0;
    const batchSize = 1000;

    while (true) {
      const { data: chunk, error } = await query.range(from, from + batchSize - 1);

      if (error) {
        console.error("❌ Gagal ambil data:", error.message);
        break;
      }

      if (!chunk || chunk.length === 0) break;

      allData = [...allData, ...(chunk as UangSakuData[])];

      if (chunk.length < batchSize) break;
      if (!adaRentang) break; // default cukup 1000 terbaru

      from += batchSize;
    }

    setData(allData);
    setLoading(false);
  };

  // ✅ panggil ulang setiap kali filter outlet atau context berubah
  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntityId, entityCtx, range]);

  // --- CEGAH EDIT TERHAPUS ---
  const cekKasStatus = async (data: UangSakuData[]) => {
    const ids = data.map((row) => row.id);
    const existingIds = new Set<number>();
    const chunkSize = 200;

    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);

      const { data: kasList, error } = await supabase
        .from("kas_harian")
        .select("sumber_id")
        .eq("sumber_tabel", "uang_saku_driver")
        .in("sumber_id", chunk);

      if (error) {
        console.error("❌ Error cek kas:", error);
        continue;
      }

      kasList?.forEach((item) => {
        existingIds.add(Number(item.sumber_id));
      });
    }

    const map: Record<number, boolean> = {};

    for (const row of data) {
      map[row.id] = !existingIds.has(row.id);
    }

    setKasHilangMap(map);
  };

  useEffect(() => {
    if (data.length > 0) {
      cekKasStatus(data);
    }
  }, [data]);

  useEffect(() => {
    let lastRefresh = 0;

    const handleVisibilityChange = () => {
      const now = Date.now();
      if (document.visibilityState === "visible" && now - lastRefresh > 3000) {
        lastRefresh = now;
        fetchData();
        cekKasStatus(data);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [data]);

  // --- SEARCH ---
  useEffect(() => {
    if (loading) return; // 🔥 cegah filter jalan saat loading
    let filteredData = [...data];

    // 🔍 SEARCH
    if (search.trim() !== "") {
      const keyword = search.toLowerCase();
      filteredData = filteredData.filter(
        (d) =>
          d.no_uang_saku?.toLowerCase().includes(keyword) ||
          d.no_surat_jalan?.toLowerCase().includes(keyword) ||
          d.driver?.toLowerCase().includes(keyword) ||
          d.no_polisi?.toLowerCase().includes(keyword)
      );
    }

    // 📅 DATE RANGE FILTER (berdasarkan field tanggal)
    const start = range[0]?.startDate;
    const end = range[0]?.endDate;

    if (start && end) {
      const endDate = new Date(end);
      endDate.setHours(23, 59, 59, 999);

      filteredData = filteredData.filter((d) => {
        const tgl = new Date(d.tanggal);
        return tgl >= start && tgl <= endDate;
      });
    }

    setFiltered(filteredData);
    setCurrentPage(1);
  }, [search, data, range]);

  // --- PAGINATION ---
  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = filtered.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    if (showPicker && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPickerStyle({
        top: rect.bottom + 5,
        left: rect.left,
      });
    }
  }, [showPicker]);

  // --- Reset checkbox saat pindah halaman ---
  useEffect(() => {
    setSelected([]); // kosongkan semua checkbox setiap kali pindah halaman
  }, [currentPage]);

  // --- SELECT ALL CHECKBOX ---
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const handleSelectAll = () => {
    if (selected.length === paginatedData.length) setSelected([]);
    else setSelected(paginatedData.map((item) => item.id));
  };

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < paginatedData.length;
    }
  }, [selected, paginatedData]);

  const handleSelect = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Uang saku yang surat jalannya sudah diproses Premi Driver TIDAK boleh
  // dihapus langsung: baris kas keluarnya hilang sedangkan realisasi saku
  // di premi tetap tinggal, sehingga saldo kas sistem kelebihan (selisih
  // kas 21 Nov 2026). Hapus Premi Driver-nya dulu, baru uang sakunya.
  const cekPremiUntukUangSaku = async (ids: number[]): Promise<string[]> => {
    const { data: rows, error: usErr } = await supabase
      .from("uang_saku_driver")
      .select("id, no_uang_saku, no_surat_jalan")
      .in("id", ids);
    if (usErr) throw usErr;
    const sjList = [
      ...new Set((rows ?? []).map((r) => r.no_surat_jalan).filter(Boolean)),
    ];
    if (sjList.length === 0) return [];
    const { data: premis, error: pdErr } = await supabase
      .from("premi_driver")
      .select("no_premi_driver, no_surat_jalan")
      .in("no_surat_jalan", sjList);
    if (pdErr) throw pdErr;
    return (premis ?? []).map((p) => {
      const us = (rows ?? []).find((r) => r.no_surat_jalan === p.no_surat_jalan);
      return `${us?.no_uang_saku ?? "Uang saku"} (${p.no_surat_jalan}) sudah diproses di Premi Driver ${p.no_premi_driver}`;
    });
  };

  const tolakBilaSudahPremi = async (
    ids: number[],
    aksi: "dihapus" | "diedit" = "dihapus"
  ): Promise<boolean> => {
    let terhalang: string[];
    try {
      terhalang = await cekPremiUntukUangSaku(ids);
    } catch {
      alert(
        `❌ Gagal memeriksa Premi Driver, ${
          aksi === "diedit" ? "pengeditan" : "penghapusan"
        } dibatalkan demi keamanan kas. Coba lagi.`
      );
      return true;
    }
    if (terhalang.length > 0) {
      alert(
        `❌ Tidak bisa ${aksi}:\n` +
          terhalang.join("\n") +
          `\n\nHapus Premi Driver-nya terlebih dahulu, baru uang sakunya bisa ${aksi}.`
      );
      return true;
    }
    return false;
  };

  // --- DELETE SELECTED ---
  const handleDeleteSelected = async () => {
    if (selected.length === 0) return alert("Pilih data terlebih dahulu!");
    if (await tolakBilaSudahPremi(selected)) return;
    if (!confirm("Yakin ingin hapus data terpilih?")) return;

    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;

    // 0. Cek apakah ada Uang Saku hasil konversi dari Kasbon Uang Saku (KUS-)
    const { data: linkedKasbons } = await supabase
      .from("kasbon")
      .select("id, driver, no_polisi, no_surat_jalan, tanggal_berangkat, kode_rute, keterangan")
      .in("uang_saku_id", selected)
      .eq("entity_id", targetEntity);

    // 1. Hapus dulu semua baris kas_harian yang terkait
    const { error: kasError } = await supabase
      .from("kas_harian")
      .delete()
      .eq("sumber_tabel", "uang_saku_driver")
      .in("sumber_id", selected)
      .eq("entity_id", targetEntity); // ✅ filter entity

    if (kasError) {
      alert("❌ Gagal hapus data Kas Harian: " + kasError.message);
      return;
    }

    // 1b. Bila berasal dari konversi Kasbon Uang Saku, bersihkan header/sisa realisasinya & kembalikan status KUS ke BELUM REALISASI
    if (linkedKasbons && linkedKasbons.length > 0) {
      const kbIds = linkedKasbons.map((k) => k.id);
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .in("sumber_id", kbIds)
        .eq("entity_id", targetEntity);
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .in("sumber_id", kbIds)
        .eq("entity_id", targetEntity);

      for (const kb of linkedKasbons) {
        const tglFmt = kb.tanggal_berangkat
          ? new Date(kb.tanggal_berangkat)
              .toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric" })
              .replaceAll("/", "-")
          : "";
        const restoredKet = kb.driver
          ? `Kasbon Uang Saku: ${kb.driver}; ${kb.no_polisi || ""}; ${kb.no_surat_jalan || ""}; ${tglFmt}; ${kb.kode_rute || ""}`
          : kb.keterangan || "";
        await supabase
          .from("kasbon")
          .update({
            status: "BELUM REALISASI",
            jumlah_realisasi: 0,
            tanggal_realisasi: null,
            uang_saku_id: null,
            no_uang_saku: null,
            keterangan: restoredKet,
            updated_at: new Date().toISOString(),
          })
          .eq("id", kb.id)
          .eq("entity_id", targetEntity);
      }
    }

    // 2. Hapus data utama dari uang_saku_driver
    const { error: usError } = await supabase
      .from("uang_saku_driver")
      .delete()
      .in("id", selected)
      .eq("entity_id", targetEntity); // ✅ filter entity

    if (usError) {
      alert("❌ Gagal hapus Uang Saku: " + usError.message);
      return;
    }

    alert("✅ Data terpilih berhasil dihapus lengkap.");

    setSelected([]);
    fetchData();
    await fetchSjList();
  };

  // --- EXPORT EXCEL ---
  const handleExportExcel = () => {
    exportTableToExcel(filtered, {
      filename: "UangSakuDriver.xlsx",
      sheetName: "Uang Saku Driver",
      columns: [
        { label: "Tanggal", key: "tanggal", type: "date", format: toDate },
        { label: "No Uang Saku", key: "no_uang_saku" },
        { label: "No Surat Jalan", key: "no_surat_jalan" },
        { label: "Tanggal Berangkat", key: "tanggal_berangkat", type: "date", format: toDate },
        { label: "Tanggal Kembali", key: "tanggal_kembali", type: "date", format: toDate },
        { label: "Driver", key: "driver" },
        { label: "Crew", key: "crew" },
        { label: "No Polisi", key: "no_polisi" },
        { label: "Kode Unit", key: "kode_unit" },
        { label: "Kode Rute", key: "kode_rute" },
        { label: "BBM", key: "bbm", type: "currency" },
        { label: "Uang Makan", key: "uang_makan", type: "currency" },
        { label: "Parkir", key: "parkir", type: "currency" },
        { label: "Jumlah", key: "jumlah", type: "currency" },
        { label: "Kartu E-Toll", key: "kartu_etoll" },
        { label: "Created At", key: "created_at", type: "date", format: toDate },
      ]
    });
  };

  // --- Cetak Uang Saku ---
  const handlePrintSelected = () => {
    if (selected.length === 0) {
      alert("Pilih data Uang Saku yang ingin dicetak!");
      return;
  }

  // Ambil hanya ID pertama (atau bisa ubah jadi multiple print)
    const idCetak = selected[0];
    const dataCetak = data.find((d) => d.id === idCetak);

    if (!dataCetak) {
      alert("Data tidak ditemukan!");
      return;
    }

    // Buka halaman print-ready
    const printWindow = window.open(
      `/cetak-uang-saku?no=${dataCetak.no_uang_saku}&autoPrint=true`,
      "_blank"
    );

    if (!printWindow) {
      alert("Gagal membuka jendela cetak. Periksa popup blocker browser kamu.");
    }
  };

  // --- EDIT ---
  const handleEdit = async (item: UangSakuData) => {
    if (kasHilangMap[item.id]) {
      alert("❌ Transaksi kas sudah dihapus. Tidak bisa diedit.");
      return;
    }
    // Sama seperti Delete: uang saku yang sudah diproses Premi Driver
    // tidak boleh diedit (nominal/SJ berubah, realisasi di premi tidak).
    if (await tolakBilaSudahPremi([item.id], "diedit")) return;

    setFormData({
      ...item,
      id_kas_harian: item.id_kas_harian ?? undefined,
    });

    setSjSearch(item.no_surat_jalan || ""); // ✅ sinkronkan dropdown
    setHighlightedIndex(-1);
    setShowDropdown(false);

    setShowForm(true);
  };

  // --- DELETE ROW ---
  const handleDelete = async (id: number) => {
    if (await tolakBilaSudahPremi([id])) return;
    if (!confirm("Yakin ingin hapus data ini?")) return;

    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;

    // 0. Cek apakah Uang Saku ini berasal dari konversi Kasbon Uang Saku (KUS-)
    const { data: linkedKasbon } = await supabase
      .from("kasbon")
      .select("id, driver, no_polisi, no_surat_jalan, tanggal_berangkat, kode_rute, keterangan")
      .eq("uang_saku_id", id)
      .eq("entity_id", targetEntity)
      .maybeSingle();

    // 1. Hapus dulu di kas_harian
    const { error: kasError } = await supabase
      .from("kas_harian")
      .delete()
      .eq("sumber_tabel", "uang_saku_driver")
      .eq("sumber_id", id)
      .eq("entity_id", targetEntity); // ✅ filter entity

    if (kasError) {
      alert("❌ Gagal menghapus data di Kas Harian: " + kasError.message);
      return;
    }

    if (linkedKasbon) {
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .eq("sumber_id", linkedKasbon.id)
        .eq("entity_id", targetEntity);
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .eq("sumber_id", linkedKasbon.id)
        .eq("entity_id", targetEntity);

      const tglFmt = linkedKasbon.tanggal_berangkat
        ? new Date(linkedKasbon.tanggal_berangkat)
            .toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric" })
            .replaceAll("/", "-")
        : "";
      const restoredKet = linkedKasbon.driver
        ? `Kasbon Uang Saku: ${linkedKasbon.driver}; ${linkedKasbon.no_polisi || ""}; ${linkedKasbon.no_surat_jalan || ""}; ${tglFmt}; ${linkedKasbon.kode_rute || ""}`
        : linkedKasbon.keterangan || "";

      await supabase
        .from("kasbon")
        .update({
          status: "BELUM REALISASI",
          jumlah_realisasi: 0,
          tanggal_realisasi: null,
          uang_saku_id: null,
          no_uang_saku: null,
          keterangan: restoredKet,
          updated_at: new Date().toISOString(),
        })
        .eq("id", linkedKasbon.id)
        .eq("entity_id", targetEntity);
    }

    // 2. Hapus data utama di uang_saku_driver
    const { error: usError } = await supabase
      .from("uang_saku_driver")
      .delete()
      .eq("id", id)
      .eq("entity_id", targetEntity); // ✅ filter entity

    if (usError) {
      alert("❌ Gagal menghapus Uang Saku: " + usError.message);
      return;
    }

    alert("✅ Data Uang Saku & Kas Harian berhasil dihapus.");

    fetchData();       // refresh tabel utama
    await fetchSjList();
  };

  // --- SUBMIT ---
  const [isSubmitting, setIsSubmitting] = useState(false);

const handleSubmit = async (e?: React.FormEvent<HTMLFormElement>) => {
  if (e) e.preventDefault();
  if (isSubmitting) return false;
  setIsSubmitting(true);

  // ✅ Tentukan entity target sekali di awal
  const targetEntity =
    entityCtx?.tipe === "pusat" && selectedEntityId
      ? selectedEntityId
      : entityCtx?.entity_id;

  try {
    const activeUserId = requireActiveUserId(customUser?.id);
    if (!activeUserId) return false;

    // --- Validasi wajib ---
    const wajibIsi = [
      { field: "no_surat_jalan", label: "No Surat Jalan" },
      { field: "driver", label: "Driver" },
      { field: "no_polisi", label: "Nomor Polisi" },
      { field: "kode_rute", label: "Kode Rute" },
      { field: "tanggal_berangkat", label: "Tanggal Berangkat" },
      { field: "tanggal_kembali", label: "Tanggal Kembali" },
    ];
    for (const { field, label } of wajibIsi) {
      const value = formData[field as keyof UangSakuData];
      if (!value || value.toString().trim() === "") {
        alert(`❌ ${label} wajib diisi.`);
        return false;
      }
    }

    // --- Bersihkan numeric & hitung jumlah ---
    const numericFields = ["bbm", "uang_makan", "parkir"];
    const cleanedData = { ...formData } as Partial<Record<keyof UangSakuData, string | number | null>>;
    numericFields.forEach((f) => {
      const key = f as keyof UangSakuData;
      const val = cleanedData[key];
      const parsed =
        val === "" || val === undefined || val === null
          ? 0
          : Number(String(val).replace(/[^\d.-]/g, ""));
      cleanedData[key] = Number.isNaN(parsed) ? 0 : parsed;
    });
    cleanedData.jumlah =
      Number(cleanedData.bbm ?? 0) +
      Number(cleanedData.uang_makan ?? 0) +
      Number(cleanedData.parkir ?? 0);

    const isEdit = formData.id && Number(formData.id) !== 0;
    let finalNomor = formData.no_uang_saku?.trim();
    let dbError = null;
    const waktu = new Date().toTimeString().slice(0, 8);

    if (isEdit) {
        if (await tolakBilaSudahPremi([Number(formData.id)], "diedit")) return false;
        // --- UPDATE Uang Saku Driver ---
        const { error } = await supabase
          .from("uang_saku_driver")
          .update({
            ...cleanedData,
            no_uang_saku: finalNomor,
            entity_id: targetEntity,
          })
          .eq("id", formData.id);
        dbError = error;

        // --- UPDATE Kas Harian ---
        if (formData.id_kas_harian) {
          // pastikan jumlah dihitung ulang
          const nominalBaru = 
            Number(cleanedData.bbm ?? 0) + 
            Number(cleanedData.uang_makan ?? 0) + 
            Number(cleanedData.parkir ?? 0);

          // ambil baris kas_harian yang terkait
          const { data: kasLama } = await supabase
            .from("kas_harian")
            .select("saldo_awal")
            .eq("id", formData.id_kas_harian)
            .single();

          const saldoAwalLama = Number(kasLama?.saldo_awal ?? 0);
          const saldoAkhirBaru = saldoAwalLama - nominalBaru;
          const currentUserId = activeUserId;
          const keberangkatan = toWIBDateString(new Date(formData.tanggal_berangkat), "display");
          const rute = formData.kode_rute ?? "";

          const kasPayload = {
            tanggal: cleanedData.tanggal,
            waktu,
            bukti_transaksi: finalNomor,
            keterangan: `Uang Saku Driver ${formData.driver}; ${cleanedData.no_polisi}; ${cleanedData.no_surat_jalan}; ${keberangkatan}; ${rute}`,
            jenis_transaksi: "kredit",
            kategori: "UANG_SAKU",
            nominal: nominalBaru,              // ✅ overwrite nominal baru
            saldo_awal: saldoAwalLama,
            saldo_akhir: saldoAkhirBaru,
            user_id: currentUserId,
            sumber_id: formData.id,
            sumber_tabel: "uang_saku_driver",
            updated_at: new Date().toISOString(),
            entity_id: targetEntity,
          };

          await supabase
            .from("kas_harian")
            .update(kasPayload)
            .eq("id", formData.id_kas_harian)
            .eq("entity_id", targetEntity);   // ✅ update langsung by id
        }
      } else {
        // --- INSERT BARU ---
        delete cleanedData.id;

        if (!entityCtx) {
          alert("Entity context belum siap");
          return false;
        }

        // Kunci keras per SJ: tolak bila SJ sudah dikunci di Kasbon Uang Saku aktif
        const { data: lockedByKus } = await supabase
          .from("kasbon")
          .select("no_kasbon")
          .eq("entity_id", targetEntity)
          .eq("jenis_kasbon", "UANG_SAKU")
          .eq("status", "BELUM REALISASI")
          .eq("no_surat_jalan", formData.no_surat_jalan)
          .limit(1);
        if (lockedByKus && lockedByKus.length > 0) {
          alert(
            `❌ No. Surat Jalan ${formData.no_surat_jalan} sudah tercatat di Kasbon Uang Saku (${lockedByKus[0].no_kasbon}). Gunakan tombol "Jadikan Uang Saku" di menu Kasbon.`
          );
          return false;
        }

        // ✅ Tentukan prefix nomor
        let outletPrefix = "US";
        if (entityCtx.tipe === "outlet") {
          outletPrefix = `${entityCtx.kode}-US`;
        } else if (selectedEntityId && selectedEntityId !== entityCtx.entity_id) {
          const ent = entities.find((e) => e.id === selectedEntityId);
          outletPrefix = ent?.kode ? `${ent.kode}-US` : "US";
        }

        // --- Generate nomor uang saku dulu ---
        const result = await insertWithAutoNomor({
          table: "uang_saku_driver",
          prefix: outletPrefix,
          nomorField: "no_uang_saku",
          data: { ...cleanedData, entity_id: targetEntity },
          previewOnly: true, // ✅ hanya generate nomor
          entityId: targetEntity,
        });

        if (!result.success || !result.nomor) {
          alert("❌ Gagal generate nomor: " + result.error);
          return false;
        }
        finalNomor = result.nomor;
        cleanedData.no_uang_saku = finalNomor;

        // --- Insert ke uang_saku_driver sekali saja ---
        const { data: insertedRow, error: insertError } = await supabase
          .from("uang_saku_driver")
          .insert({ ...cleanedData, entity_id: targetEntity })
          .select("id")
          .single();
        if (insertError || !insertedRow?.id) {
          alert("❌ Gagal insert Uang Saku Driver: " + insertError?.message);
          return false;
        }

        // --- Insert ke kas_harian dengan sumber_id & bukti_transaksi yang jelas ---
        const { data: lastRow } = await supabase
          .from("kas_harian")
          .select("*")
          .order("tanggal", { ascending: false })
          .order("id", { ascending: false })
          .limit(1)
          .single();

        const saldoAwal = Number(lastRow?.saldo_akhir ?? 0);
        const nominal = Number(cleanedData.jumlah ?? 0);
        const saldoAkhir = saldoAwal - nominal;
        const currentUserId = activeUserId;

        // ✅ rakit keterangan dengan format sama seperti update
        const keberangkatan = toWIBDateString(new Date(formData.tanggal_berangkat), "display"); 
        const rute = formData.kode_rute ?? "";

        const kasPayload = {
          tanggal: cleanedData.tanggal,
          waktu,
          bukti_transaksi: finalNomor,
          keterangan: `Uang Saku Driver ${formData.driver}; ${formData.no_polisi}; ${formData.no_surat_jalan}; ${keberangkatan}; ${rute}`,
          jenis_transaksi: "kredit",
          kategori: "UANG_SAKU",
          nominal,
          saldo_awal: saldoAwal,
          saldo_akhir: saldoAkhir,
          user_id: currentUserId,
          sumber_id: insertedRow.id,
          sumber_tabel: "uang_saku_driver",
          updated_at: new Date().toISOString(),
          entity_id: targetEntity,
        };

        // --- Insert kas_harian dan ambil id ---
        const { data: insertedKas, error: kasError } = await supabase
          .from("kas_harian")
          .insert(kasPayload)
          .select("id")
          .single();

        if (kasError || !insertedKas?.id) {
          alert("❌ Gagal insert Kas Harian: " + kasError?.message);
          return false;
        }

        // --- Update uang_saku_driver dengan id_kas_harian ---
        await supabase
          .from("uang_saku_driver")
          .update({ id_kas_harian: insertedKas.id })
          .eq("id", insertedRow.id);
      }

      if (dbError) {
        alert("❌ Gagal menyimpan: " + dbError.message);
        return false;
      }

      alert(`✅ Saku Driver ${finalNomor} berhasil disimpan.`);
      fetchData();
      await fetchSjList();
      return finalNomor;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert("Terjadi kesalahan: " + message);
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- CHANGE HANDLER ---
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    let numericFields = ["bbm", "uang_makan", "parkir"];
    if (numericFields.includes(name)) {
      const raw = value.replace(/[^\d]/g, "");
      setFormData((prev) => ({
        ...prev,
        [name]: raw === "" ? 0 : parseInt(raw),
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // --- AUTO HITUNG JUMLAH ---
  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      jumlah: (prev.bbm || 0) + (prev.uang_makan || 0) + (prev.parkir || 0),
    }));
  }, [formData.bbm, formData.uang_makan, formData.parkir]);

  const formatRupiah = (num: number) =>
    "Rp " + (num ? num.toLocaleString("id-ID") : "0");

  // --- Tambahkan / ganti state & fetch di atas komponen ---
  interface ActiveKusInfo {
    id: number;
    no_kasbon: string;
    no_surat_jalan: string | null;
    tanggal_berangkat: string | null;
    kode_rute: string | null;
    driver: string | null;
    jumlah_kasbon: number;
  }
  const [sjList, setSjList] = useState<SuratJalanRow[]>([]);
  const [activeKusList, setActiveKusList] = useState<ActiveKusInfo[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [sjSearch, setSjSearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  const fetchSjList = async () => {
    try {
      if (!entityCtx?.entity_id) return;

      const targetEntity =
        entityCtx.tipe === "pusat" && selectedEntityId
          ? selectedEntityId
          : entityCtx.entity_id;

      const [{ data, error }, { data: kusRows }] = await Promise.all([
        supabase.rpc("get_sj_belum_saku", { entity_filter: targetEntity }),
        supabase
          .from("kasbon")
          .select("id, no_kasbon, no_surat_jalan, tanggal_berangkat, kode_rute, driver, jumlah_kasbon")
          .eq("entity_id", targetEntity)
          .eq("jenis_kasbon", "UANG_SAKU")
          .eq("status", "BELUM REALISASI"),
      ]);

      if (error) throw error;

      const activeKus = (kusRows ?? []) as ActiveKusInfo[];
      setActiveKusList(activeKus);

      const lockedSj = new Set(
        activeKus
          .filter((k) => k.no_surat_jalan)
          .map((k) => String(k.no_surat_jalan).trim().toLowerCase())
      );

      const filteredSj = ((data ?? []) as SuratJalanRow[]).filter(
        (sj) => !lockedSj.has(String(sj.no_surat_jalan || "").trim().toLowerCase())
      );

      setSjList(filteredSj);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("❌ Gagal ambil SJ:", message);
      setSjList([]);
    }
  };

  useEffect(() => {
    fetchSjList();
  }, [selectedEntityId, entityCtx]);

// --- Fungsi pilih SJ (ditrigger sebelum blur karena onMouseDown di item) ---
interface SuratJalanRow {
  id?: number;
  no_surat_jalan: string;
  tanggal_berangkat: string;
  tanggal_kembali: string;
  driver: string;
  crew: string;
  no_polisi: string;
  kode_unit: string;
  kode_rute: string;
}

const handleSelectSj = (sj: SuratJalanRow) => {

  // Pastikan field ada; gunakan empty string jika tidak
  const noSj = sj?.no_surat_jalan ?? "";
  const tBerangkat = sj?.tanggal_berangkat ?? "";
  const tKembali = sj?.tanggal_kembali ?? "";
  const driver = sj?.driver ?? "";
  const crew = sj?.crew ?? "";
  const noPol = sj?.no_polisi ?? "";
  const kodeUnit = sj?.kode_unit ?? "";
  const kodeRute = sj?.kode_rute ?? "";

  // AUTO SEARCH DI SURAT JALAN
  setFormData((prev) => ({
    ...prev,
    no_surat_jalan: noSj,
    tanggal_berangkat: tBerangkat,
    tanggal_kembali: tKembali,
    driver,
    crew,
    no_polisi: noPol,
    kode_unit: kodeUnit,
    kode_rute: kodeRute,
  }));

  setSjSearch(noSj);
  setShowDropdown(false);

  // opsional: fokus kembali ke input jika butuh
  // inputRef?.current?.focus();
};

  // --- Escape key untuk tutup form ---
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => e.key === "Escape" && setShowForm(false);
    setFormData(defaultFormData); // <-- reset
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  // --- Auto isi NO USD saat klik Tambah (preview saja) ---
  const handleTambah = async (): Promise<void> => {
    try {

      await fetchSjList();

      setFormData({ ...defaultFormData });
      setSjSearch("");
      setShowDropdown(false);
      setHighlightedIndex(-1);

      // ✅ Tentukan entity target sekali di awal (di handleSubmit & handleTambah)
      const targetEntity =
        entityCtx?.tipe === "pusat" && selectedEntityId
          ? selectedEntityId
          : entityCtx?.entity_id;

      // Validasi entity
      if (!targetEntity) {
        alert("❌ Entity target belum siap. Pilih outlet atau tunggu context ter-load.");
        setIsSubmitting(false);
        return;
      }

      // Prefix konsisten
      let outletPrefix = "US";
      if (entityCtx?.tipe === "outlet") {
        outletPrefix = `${entityCtx.kode}-US`; // ✅ tambahkan strip
      } else if (selectedEntityId && selectedEntityId !== entityCtx?.entity_id) {
        const ent = entities.find((e) => e.id === selectedEntityId);
        outletPrefix = ent?.kode ? `${ent.kode}-US` : "US";
      }

      // Generate nomor preview
      const { success, nomor, error } = await insertWithAutoNomor({
        table: "uang_saku_driver",
        prefix: outletPrefix,
        data: { entity_id: targetEntity },
        entityId: targetEntity, // ✅ filter per entitas
        nomorField: "no_uang_saku",
        previewOnly: true,
      });

      if (!success || !nomor) throw new Error(error || "Gagal buat nomor baru");

      setFormData((prev) => ({ ...prev, no_uang_saku: nomor }));
      setShowForm(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      alert("❌ Terjadi kesalahan saat membuat nomor uang saku: " + message);
    }
  };

  const handleCloseForm = () => {
    setFormData(defaultFormData);
    setSjSearch("");        // ✅ reset search
    setShowDropdown(false);
    setHighlightedIndex(-1);
    setShowForm(false);
  };

  if (loadingCtx) {
    return <div className="p-4 text-gray-600">Memuat Data Cabang...</div>;
  }

  if (!customUser || !entityCtx) {
    return <div className="p-4 text-red-600">Entity atau user tidak valid</div>;
  }

  return (
    <div className="p-4 bg-white rounded shadow">
    {/* POP UP FORM */}
    {showForm && (
      <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-start pt-24 overflow-y-auto">
        <div className="bg-white w-full max-w-3xl rounded-lg shadow-2xl p-6 relative mb-10">
          <button
            className="absolute top-3 right-3 text-gray-500 hover:text-gray-800"
            onClick={handleCloseForm}
          >
            <FiX size={22} />
          </button>

          <h2 className="text-2xl font-semibold mb-4 text-center">
            Form Uang Saku Driver
          </h2>

          {/* Banner Info Kuning Non-Blocking bila driver sedang memegang Kasbon Uang Saku (KUS-) aktif */}
          {formData.driver &&
            activeKusList.some(
              (k) => k.driver && k.driver.trim().toLowerCase() === formData.driver.trim().toLowerCase()
            ) && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded p-3 mb-4 text-xs space-y-1">
                <div className="font-bold">
                  ℹ️ Info: Driver {formData.driver} saat ini sedang memegang Kasbon Uang Saku aktif:
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {activeKusList
                    .filter(
                      (k) =>
                        k.driver &&
                        k.driver.trim().toLowerCase() === formData.driver.trim().toLowerCase()
                    )
                    .map((k) => (
                      <li key={k.id}>
                        <b>{k.no_kasbon}</b> — SJ: <b>{k.no_surat_jalan || "-"}</b> (Berangkat:{" "}
                        {k.tanggal_berangkat
                          ? new Date(k.tanggal_berangkat)
                              .toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })
                              .replaceAll("/", "-")
                          : "-"}
                        , Rute: {k.kode_rute || "-"}) — <b>{formatRupiah(Number(k.jumlah_kasbon || 0))}</b>
                      </li>
                    ))}
                </ul>
                <div className="text-[11px] text-amber-800 pt-0.5">
                  *Tidak memblokir simpan bila memang beda jadwal keberangkatan. Namun jika SJ ini adalah pengganti jadwal yang bergeser, gunakan tombol <b>Jadikan Uang Saku</b> di menu <b>Kasbon</b> agar tidak keluar uang dobel.
                </div>
              </div>
            )}

          <form
            onSubmit={async (e: React.FormEvent<HTMLFormElement>) => {
              e.preventDefault();
                const nomorFinal = await handleSubmit();
                  if (!nomorFinal) return;

                const confirmPrint = window.confirm("Cetak Bukti Uang Saku?");
                  if (confirmPrint) {
                    window.open(
                    `/cetak-uang-saku?no=${nomorFinal}&autoPrint=true`,
                    "_blank"
                    );
                  }

                  // Baru reset form (setelah cetak)
                  setShowForm(false);
                  setFormData(defaultFormData);
            }}
              className="grid grid-cols-2 gap-4 pb-6"
            >
            
            {/* No Saku Driver */}
            <div className="col-span-2">
              <label className="block mb-1 font-semibold">No Uang Saku Driver</label>
              <input
                type="text"
                name="no_uang_saku"
                value={formData.no_uang_saku || ""}
                readOnly={true} // kalau pas edit bisa ganti no, pakai {formData.id === 0}
                onChange={(e) =>
                  setFormData({ ...formData, no_uang_saku: e.target.value })
                }
                className={`w-full border rounded px-3 py-2 ${true ? "bg-gray-100 cursor-not-allowed" : ""}`}
              />
            </div>

            {/* Tanggal Keluar */}
            <div>
              <label className="block mb-1 font-semibold">Tanggal Uang Saku</label>
              <input
                type="date"
                name="tanggal"
                value={formData.tanggal || ""}
                onChange={handleChange}
                onFocus={(e) => (e.target.showPicker ? e.target.showPicker() : null)}
                className="w-full border rounded px-3 py-2"
              />
            </div>

            {/* No Surat Jalan (autocomplete) */}
            <div className="relative">
              <label className="block mb-1 font-semibold">No Surat Jalan</label>
              <input
                type="text"
                name="no_surat_jalan"
                value={sjSearch || formData.no_surat_jalan || ""}
                onChange={(e) => {
                  const value = e.target.value;
                  setSjSearch(value);
                  setShowDropdown(true);
                  setHighlightedIndex(-1);
                  setFormData((prev) => ({ ...prev, no_surat_jalan: value }));
                }}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => {
                  setTimeout(() => setShowDropdown(false), 150);
                }}
                onKeyDown={(e) => {
                  const filtered = sjList.filter((sj) =>
                    sj.no_surat_jalan
                      ?.toLowerCase()
                      .includes(sjSearch.toLowerCase())
                  );

                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlightedIndex((prev) => {
                      const next = prev < filtered.length - 1 ? prev + 1 : 0;
                      const el = document.getElementById(`sj-item-${next}`);
                      if (el) el.scrollIntoView({ block: "nearest" });
                      return next;
                    });
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlightedIndex((prev) => {
                      const next = prev > 0 ? prev - 1 : filtered.length - 1;
                      const el = document.getElementById(`sj-item-${next}`);
                      if (el) el.scrollIntoView({ block: "nearest" });
                      return next;
                    });
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    if (highlightedIndex >= 0 && highlightedIndex < filtered.length) {
                      handleSelectSj(filtered[highlightedIndex]);
                    }
                  } else if (e.key === "Escape") {
                    setShowDropdown(false);
                  }
                }}
                placeholder="Cari No Surat Jalan..."
                className="w-full border rounded px-3 py-2"
                autoComplete="off"
              />

              {showDropdown && (
                <ul
                  id="sj-list"
                  className="absolute z-50 w-full max-h-60 overflow-auto bg-white border rounded mt-1 shadow-lg"
                >
                  {sjList
                    .filter((sj) =>
                      sj.no_surat_jalan
                        ?.toLowerCase()
                        .includes(sjSearch.toLowerCase())
                    )
                    .map((sj, idx) => (
                      <li
                        key={sj.id ?? `${sj.no_surat_jalan}-${idx}`}
                        id={`sj-item-${idx}`}
                        onMouseDown={(ev) => {
                          ev.preventDefault();
                          handleSelectSj(sj);
                        }}
                        className={`px-3 py-2 cursor-pointer ${
                          highlightedIndex === idx ? "bg-blue-100" : "hover:bg-gray-200"
                        }`}
                      >
                        {sj.no_surat_jalan}
                      </li>
                    ))}

                  {sjList.filter((sj) =>
                    sj.no_surat_jalan
                      ?.toLowerCase()
                      .includes(sjSearch.toLowerCase())
                  ).length === 0 && (
                    <li className="px-3 py-2 text-gray-400">Tidak ditemukan</li>
                  )}
                </ul>
              )}
            </div>

            {/* Tanggal Berangkat */}
            <div>
              <label className="block mb-1 font-semibold">Tanggal Berangkat & Kembali</label>
              <input
                type="text"
                readOnly
                value={
                  formData.tanggal_berangkat && formData.tanggal_kembali
                    ? `${new Date(formData.tanggal_berangkat)
                        .toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })
                        .replaceAll("/", "-")} s/d ${new Date(formData.tanggal_kembali)
                        .toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })
                        .replaceAll("/", "-")}`
                    : ""
                }
                className="w-full border rounded px-3 py-2 bg-gray-100"
              />
            </div>

            {/* Driver / Crew */}
            <div>
              <label className="block mb-1 font-semibold">Driver / Crew</label>
              <input
                type="text"
                readOnly
                name="driver"
                value={formData.driver || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 bg-gray-100"
                placeholder="Nama Driver / Crew"
              />
            </div>

            {/* No Polisi */}
            <div>
              <label className="block mb-1 font-semibold">No Polisi</label>
              <input
                type="text"
                readOnly
                name="no_polisi"
                value={formData.no_polisi || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 bg-gray-100"
              />
            </div>

            {/* Kode Unit */}
            <div>
              <label className="block mb-1 font-semibold">Kode Unit</label>
              <input
                type="text"
                readOnly
                name="kode_unit"
                value={formData.kode_unit || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 bg-gray-100"
              />
            </div>

            {/* Kode Rute */}
            <div>
              <label className="block mb-1 font-semibold">Kode Rute</label>
              <input
                type="text"
                readOnly
                name="kode_rute"
                value={formData.kode_rute || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 bg-gray-100"
              />
            </div>

            {/* Uang Input */}
            <div>
              <label className="block mb-1 font-semibold">BBM</label>
              <input
                type="text"
                name="bbm"
                value={formatRupiah(formData.bbm)}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 text-left"
              />
            </div>

            <div>
              <label className="block mb-1 font-semibold">Uang Makan</label>
              <input
                type="text"
                name="uang_makan"
                value={formatRupiah(formData.uang_makan) || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 text-left"
              />
            </div>

            <div>
              <label className="block mb-1 font-semibold">Parkir</label>
              <input
                type="text"
                name="parkir"
                value={formatRupiah(formData.parkir)}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 text-left"
              />
            </div>

            <div className="col-span-2 my-2 font-bold text-center">
              <label className="block mb-1 font-semibold">Jumlah</label>
              <input
                type="text"
                name="jumlah"
                value={formatRupiah(formData.jumlah)}
                readOnly
                className="w-full border rounded px-3 py-2 bg-green-400 text-center font-bold text-xl"
              />
            </div>

            {/* Kartu Etoll */}
            <div className="col-span-2">
              <label className="block mb-1 font-semibold">Kartu Etoll</label>
              <input
                type="text"
                name="kartu_etoll"
                value={formData.kartu_etoll || ""}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2"
              />
            </div>

            {/* Submit */}
            <div className="col-span-2 flex justify-end gap-4 mt-4">
              <button
                type="button"
                onClick={handleCloseForm}
                className="bg-red-400 text-white px-4 py-2 rounded hover:bg-red-500"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className={`bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 ${
                isSubmitting ? "opacity-50 cursor-not-allowed" : ""
                }`}
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

      {/* BUTTONS */}
      <div className="w-full pr-8 mb-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">

          {/* LEFT GROUP */}
          <div className="flex flex-wrap items-center gap-3">

            <button
              onClick={handleTambah}
              className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
            >
              <FiPlus /> Tambah
            </button>

            <button
              onClick={handleDeleteSelected}
              className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
            >
              <FiTrash2 /> Hapus
            </button>

            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
            >
              <FiDownload /> Export Excel
            </button>

            <button
              onClick={handlePrintSelected}
              className="flex items-center gap-2 bg-orange-500 text-white px-4 py-2 rounded hover:bg-orange-600"
            >
              <FiPrinter /> Cetak
            </button>
          </div>

          {/* RIGHT GROUP */}
          <div className="flex flex-wrap items-center gap-3">

            {/* FILTER OUTLET */}
            {entityCtx?.tipe === "pusat" && (
              <div className="flex items-center gap-2 border px-3 py-2 rounded bg-gray-100">
                <label className="font-semibold text-sm whitespace-nowrap">
                  Outlet:
                </label>
                <select
                  value={selectedEntityId ?? entityCtx.entity_id}
                  onChange={(e) => setSelectedEntityId(e.target.value)}
                  className="border rounded px-2 py-1 text-sm"
                >
                  <option value={entityCtx.entity_id}>
                    {entityCtx.kode} - Kantor Pusat
                  </option>
                  {entities
                    .filter((ent) => ent.id !== entityCtx.entity_id)
                    .map((ent) => (
                      <option key={ent.id} value={ent.id}>
                        {ent.kode} - {ent.nama}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* DATE RANGE */}
            <div ref={triggerRef} className="flex items-center gap-2">
              <label className="font-semibold text-sm whitespace-nowrap">
                Date:
              </label>
              <input
                type="text"
                readOnly
                value={
                  range[0]?.startDate && range[0]?.endDate
                    ? `${format(range[0].startDate, "dd-MM-yyyy", { locale: id })} - ${format(range[0].endDate, "dd-MM-yyyy", { locale: id })}`
                    : "Pilih Tanggal"
                }
                onClick={() => setShowPicker(true)}
                className="border border-gray-300 rounded px-2 py-1 text-sm w-[220px] cursor-pointer"
              />
            </div>

            {/* SEARCH */}
            <div className="relative w-[300px]">
              <input
                type="text"
                placeholder="Cari Tanggal / No SJ / Driver / Nopol..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border rounded px-3 h-[42px] pr-8 text-sm"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500"
                >
                  ✕
                </button>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* DATE PICKER PORTAL (DI LUAR FLEX SUPAYA TIDAK GANGGU LAYOUT) */}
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
                  setRange([selection]);
                }
              }}
              moveRangeOnFirstSelection={false}
              showMonthAndYearPickers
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

      {/* TABLE */}
      <div className="w-full pr-8">
      <table className="min-w-[1800px] table-auto border border-gray-300">
        <thead className="bg-gray-400 text-white">
          <tr> 
            <th className="p-2 border text-center w-[40px]">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={
                selected.length === paginatedData.length &&
                paginatedData.length > 0
                }
                onChange={handleSelectAll}
              />
            </th>
            <th className="border p-2 text-center w-[50px]">Aksi</th>
            <th className="border p-2 text-center w-[150px]">Tanggal</th>
            <th className="border p-2 text-center w-[230px]">No Kas / USD</th>
            <th className="border p-2 text-center w-[230px]">No Surat Jalan</th>
            <th className="border p-2 text-center w-[300px]">Tgl Berangkat & Kembali</th>
            <th className="border p-2 text-center w-[150px]">Driver</th>
            <th className="border p-2 text-center w-[150px]">Crew</th>
            <th className="border p-2 text-center w-[150px]">No Polisi</th>
            <th className="border p-2 text-center w-[120px]">Kode Unit</th>
            <th className="border p-2 text-center w-[220px]">Kode Rute</th>
            <th className="border p-2 text-center w-[150px]">BBM</th>
            <th className="border p-2 text-center w-[150px]">Uang Makan</th>
            <th className="border p-2 text-center w-[150px]">Parkir</th>
            <th className="border p-2 text-center w-[150px]">Jumlah</th>
            <th className="border p-2 text-center w-[200px]">Kartu Etoll</th>
          </tr>
        </thead>

        <tbody>
          {loading ? (
            <tr>
              <td colSpan={16} className="text-center p-3">Memuat data...</td>
            </tr>
          ) : paginatedData.length === 0 ? (
            <tr>
              <td colSpan={16} className="text-center p-3 text-gray-500">Data kosong</td>
            </tr>
          ) : (
            paginatedData.map((item) => {
              // Format tanggal ke dd-mm-yyyy
              const formatTanggal = (tgl: string | Date): string =>
                tgl
                  ? new Date(tgl)
                      .toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })
                      .replaceAll("/", "-")
                  : "";
                
              const isKasHilang = kasHilangMap[item.id] ?? false;

              return (
                <tr
                  key={item.id}
                  className="hover:bg-yellow-300 transition-all duration-150"
                >
                  <td className="border p-0 text-center">
                    <input
                      type="checkbox"
                      checked={selected.includes(item.id)}
                      onChange={() => handleSelect(item.id)}
                    />
                  </td>
                  <td className="border p-0 text-center">
                    <div className="flex justify-center gap-[0.5px]">
                    <button
                      onClick={() => {
                        if (isKasHilang) {
                          alert("❌ Transaksi kas sudah dihapus. Data ini tidak bisa diedit.");
                          return;
                        }
                        handleEdit(item);
                      }}
                      className="text-blue-600 hover:text-blue-800 px-[5px]"
                      title="Edit"
                    >
                      <FiEdit size={16} />
                    </button>
                    <button
                       onClick={() => {
                        if (isKasHilang) {
                          alert("❌ Transaksi kas sudah dihapus. Data ini tidak bisa dihapus.");
                          return;
                        }
                        handleDelete(item.id);
                        console.log("kasHilangMap", kasHilangMap);
                      }}
                      className="text-red-600 hover:text-red-800 px-[5px]"
                      title="Hapus"
                    >
                      <FiTrash2 size={16} />
                    </button>
                    </div>
                  </td>
                  <td className="border p-0 text-center">
                    {formatTanggal(item.tanggal)}
                  </td>
                   <td className="border p-0 text-center">
                    {item.no_uang_saku}
                  </td>
                  <td className="border p-0 text-center">
                    {item.no_surat_jalan}
                  </td>

                  {/* ✅ Gabungan tanggal berangkat & kembali */}
                  <td className="border p-2 text-center">
                    {item.tanggal_berangkat && item.tanggal_kembali
                      ? `${formatTanggal(item.tanggal_berangkat)} s/d ${formatTanggal(item.tanggal_kembali)}`
                      : formatTanggal(item.tanggal_berangkat || item.tanggal_kembali)}
                  </td>

                  <td className="border p-0 text-center px-2">
                    {item.driver}
                  </td>
                  <td className="border p-0 text-center px-2">
                    {item.crew}
                  </td>
                  <td className="border p-0 text-center">
                    {item.no_polisi}
                  </td>
                  <td className="border p-0 text-center">
                    {item.kode_unit}
                  </td>
                  <td className="border p-0 text-center">
                    {item.kode_rute}
                  </td>
                  <td className="border p-0 text-right pr-2">
                    {formatRupiah(item.bbm)}
                  </td>
                  <td className="border p-00 text-right pr-2">
                    {formatRupiah(item.uang_makan)}
                  </td>
                  <td className="border p-0 text-right pr-2">
                    {formatRupiah(item.parkir)}
                  </td>
                  <td className="border p-0 text-right font-semibold pr-2">
                    {formatRupiah(item.jumlah)}
                  </td>
                  <td className="border p-0 text-center">
                    {item.kartu_etoll}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      </div>

      {/* PAGINATION */}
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
        <button
          disabled={currentPage === totalPages || totalPages === 0}
          onClick={() => setCurrentPage((p) => p + 1)}
          className="px-3 py-1 border rounded disabled:opacity-50"
        >
          Next ›
        </button>
      </div>
    </div>
  );
}