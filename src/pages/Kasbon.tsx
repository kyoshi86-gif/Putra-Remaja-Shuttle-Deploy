// src/pages/Kasbon.tsx
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import {
  FiEdit,
  FiTrash2,
  FiPlus,
  FiRotateCcw,
  FiDownload,
  FiPrinter,
  FiCornerUpLeft,
  FiArrowRightCircle,
  FiX,
} from "react-icons/fi";
import { exportTableToExcel } from "../utils/exportTableToExcel";
import { insertWithAutoNomor } from "../lib/dbUtils";
import { requireActiveUserId } from "../lib/authUser";
import { getWIBTimestampFromUTC } from "../utils/time";
import { toDate } from "./SuratJalan";
import { getEntityContext, type EntityContext } from "../lib/entityContext";
import SearchableSelect from "../components/common/SearchableSelect";


interface KasbonRow {
  id: number;
  tanggal: string; // yyyy-mm-dd
  tanggal_realisasi?: string | null;
  waktu?: string | null;
  no_kasbon: string;
  keterangan?: string | null;
  jumlah_kasbon: number;
  jumlah_realisasi: number;
  sisa?: number;
  status: string;
  user_id?: string | null;
  created_at?: string;
  updated_at?: string;
  jenis_kasbon?: string | null;
  no_surat_jalan?: string | null;
  tanggal_berangkat?: string | null;
  tanggal_kembali?: string | null;
  driver?: string | null;
  crew?: string | null;
  no_polisi?: string | null;
  kode_unit?: string | null;
  kode_rute?: string | null;
  bbm?: number | null;
  uang_makan?: number | null;
  parkir?: number | null;
  kartu_etoll?: string | null;
  uang_saku_id?: number | null;
  no_uang_saku?: string | null;
}

interface SjOptionRow {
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

interface KusFormState {
  id?: number;
  no_dokumen: string;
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
}

// ---------- helper ----------

const fmtCurrency = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : "Rp " + Number(n).toLocaleString("id-ID");


// Format input → tampil Rp xxx.xxx
const formatRupiahInput = (value: string) => {
  const number = Number(value.replace(/[^\d]/g, ""));
  return number ? "Rp " + number.toLocaleString("id-ID") : "";
};

// Extract angka murni dari input Rp
const extractNumber = (value: string) => {
  return Number(value.replace(/[^\d]/g, "")) || 0;
};

// ---------- component ----------
export default function Kasbon() {
  const [entityCtx, setEntityCtx] = useState<EntityContext | null>(null);
const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
const [entities, setEntities] = useState<{id:string; kode:string; nama:string; tipe:string}[]>([]);

useEffect(() => {
 // ambil entity context dari localStorage
  const storedUser = localStorage.getItem("custom_user");
    if (!storedUser) return;
    try {
      const parsed = JSON.parse(storedUser);
      getEntityContext(parsed.entity_id).then((ctx) => {
        setEntityCtx(ctx);
        setSelectedEntityId(ctx.entity_id); // ✅ default outlet sesuai user
      });
    } catch (err) {
      console.error("Gagal parse custom_user:", err);
    }
  }, []);

  const fetchEntities = async () => {
    const { data, error } = await supabase
      .from("entities")
      .select("id, kode, nama, tipe")
      .order("nama", { ascending: true });

    if (!error && data) {
      setEntities(data as {id:string; kode:string; nama:string; tipe:string}[]);
    }
  };

  useEffect(() => {
    if (entityCtx?.tipe === "pusat") {
      fetchEntities();   // ✅ dipanggil di sini
      fetchData();
    }
  }, [entityCtx, selectedEntityId]);

  // data
  const [data, setData] = useState<KasbonRow[]>([]);
  const [loading, setLoading] = useState(false);

  // pagination / search
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage =50;
  const [searchQ, setSearchQ] = useState("");

  // selection
  const [selected, setSelected] = useState<number[]>([]);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  // form add/edit kasbon
  const [showForm, setShowForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const defaultForm: Partial<KasbonRow> = {
    tanggal: "",
    waktu: new Date().toTimeString().slice(0, 8),
    no_kasbon: "",
    keterangan: "",
    jumlah_kasbon: 0,
    jumlah_realisasi: 0,
    status: "BELUM REALISASI",
  };
  const [formData, setFormData] = useState<Partial<KasbonRow>>(defaultForm);

  // form realisasi
  const [showRealisasi, setShowRealisasi] = useState(false);
  const [realisasiKasbonList, setRealisasiKasbonList] = useState<KasbonRow[]>([]);
  const [selectedKasbonForRealisasi, setSelectedKasbonForRealisasi] = useState<Partial<KasbonRow> | null>(null);
  // rows of realisasi to add (temporary before saving)
  const [realisasiRows, setRealisasiRows] = useState<
    { id?: number; keterangan: string; nominal: number; account_id?: string }[]
  >([]);
  const [coaList, setCoaList] = useState<{ id: string; code: string; name: string }[]>([]);

  // form pengembalian penuh dana kasbon (tanpa belanja)
  const [showKembalikan, setShowKembalikan] = useState(false);
  const [kasbonToReturn, setKasbonToReturn] = useState<KasbonRow | null>(null);
  const [tanggalKembali, setTanggalKembali] = useState<string>("");
  const [catatanKembali, setCatatanKembali] = useState<string>("");

  // form Kasbon Uang Saku (KUS-) & Jadikan Uang Saku (konversi KUS- -> US...)
  const [kusMode, setKusMode] = useState<"add_kus" | "edit_kus" | "convert_us" | null>(null);
  const [sourceKasbonForUs, setSourceKasbonForUs] = useState<KasbonRow | null>(null);
  const defaultKusForm: KusFormState = {
    no_dokumen: "",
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
  };
  const [kusForm, setKusForm] = useState<KusFormState>(defaultKusForm);
  const [sjList, setSjList] = useState<SjOptionRow[]>([]);
  const [sjSearch, setSjSearch] = useState("");
  const [showSjDropdown, setShowSjDropdown] = useState(false);
  const [sjHighlightIdx, setSjHighlightIdx] = useState(-1);

  // derived / pagination
  useEffect(() => {
    if (selectAllRef.current) {
      const pageItems = paginatedData;
      selectAllRef.current.indeterminate =
        selected.length > 0 && selected.length < pageItems.length;
    }
  }, [selected, data, currentPage]);

  // fetch kasbon
  const fetchData = async () => {
    setLoading(true);
    try {
      const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
      let query = supabase.from("kasbon").select("*")
        .order("tanggal", { ascending: false })
        .order("id", { ascending: false });

      if (targetEntity) {
        query = query.eq("entity_id", targetEntity); // ✅ filter outlet
      }

      // Hemat egress: tanpa pencarian ambil 1000 kasbon terbaru saja.
      // Dengan pencarian, kata kunci dicari di server ke seluruh data
      // sehingga kasbon lama tetap ketemu tanpa mengunduh semuanya.
      const kata = searchQ.trim().replace(/[,()]/g, " ");
      if (kata) {
        query = query.or(
          `no_kasbon.ilike.%${kata}%,keterangan.ilike.%${kata}%,status.ilike.%${kata}%,driver.ilike.%${kata}%,no_surat_jalan.ilike.%${kata}%,no_uang_saku.ilike.%${kata}%`
        );
      }
      query = query.limit(1000);

      const { data: rows, error } = await query;
      if (error) throw error;
      setData((rows || []) as KasbonRow[]);
    } catch (err) {
      console.error("Gagal ambil kasbon:", err);
      alert("Gagal ambil data kasbon. Cek console.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // also listen refresh event in case other pages trigger changes
    const handler = () => fetchData();
    window.addEventListener("refresh-kasbon", handler);
    return () => window.removeEventListener("refresh-kasbon", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pencarian dicari di server (debounce) agar kasbon lama tetap ketemu
  useEffect(() => {
    const t = setTimeout(() => fetchData(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQ]);

  // ---------- table helpers ----------
  const filtered = data.filter((r) => {
    if (!searchQ.trim()) return true;
    const q = searchQ.toLowerCase();
    return (
      String(r.no_kasbon || "").toLowerCase().includes(q) ||
      String(r.keterangan || "").toLowerCase().includes(q) ||
      String(r.status || "").toLowerCase().includes(q) ||
      String(r.driver || "").toLowerCase().includes(q) ||
      String(r.no_surat_jalan || "").toLowerCase().includes(q) ||
      String(r.no_uang_saku || "").toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = filtered.slice(startIndex, startIndex + itemsPerPage);

  // selection
  const handleSelectAll = () => {
    const ids = paginatedData.map((d) => d.id);
    if (selected.length === ids.length) setSelected([]);
    else setSelected(ids);
  };
  const handleSelect = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // ---------- Export Excel ----------
  const handleExportExcel = () => {
    exportTableToExcel(data as unknown as Record<string, unknown>[], {
      filename: "Kasbon.xlsx",
      sheetName: "Kasbon",
      columns: [
        { label: "Tanggal", key: "tanggal", type: "date", format: toDate, formatString: "dd/mm/yyyy" },
        { label: "Tanggal Realisasi", key: "tanggal_realisasi", type: "date", format: toDate, formatString: "dd/mm/yyyy" },
        { label: "Waktu", key: "waktu" },
        { label: "No Kasbon", key: "no_kasbon" },
        { label: "Keterangan", key: "keterangan" },
        { label: "Jumlah Kasbon", key: "jumlah_kasbon", type: "currency" },
        { label: "Jumlah Realisasi", key: "jumlah_realisasi", type: "currency" },
        { label: "Status", key: "status" },
        { label: "User ID", key: "user_id" },
        { label: "Updated At", key: "updated_at", type: "date", format: toDate, formatString: "dd/mm/yyyy hh:mm:ss" }
      ]
    });

  };

  // ---------- Print (simple) ----------
  const handlePrint = () => {
    const table = document.querySelector("table");
    if (!table) return alert("Tabel tidak ditemukan!");
    const w = window.open("", "_blank");
    if (!w) return alert("Pop-up diblokir");
    w.document.write("<html><head><title>Print Kasbon</title></head><body>");
    w.document.write("<h2>Kasbon</h2>");
    w.document.write(table.outerHTML);
    w.document.write("</body></html>");
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  // ---------- Add / Edit Kasbon ----------
  const openAddForm = async (row?: KasbonRow) => {
    if (row) {
      setIsEdit(true);
      setFormData({ ...row });
    } else {
      setIsEdit(false);
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}`;
      setFormData({
        tanggal: today,
        waktu: now.toTimeString().slice(0, 8),
        no_kasbon: "",
        keterangan: "",
        jumlah_kasbon: 0,
        jumlah_realisasi: 0,
        status: "BELUM REALISASI",
      });
    }
    setShowForm(true);
  };

  const handleSaveKasbon = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      // basic validation
      if (!formData.tanggal || !formData.jumlah_kasbon) {
        alert("Tanggal dan Nominal Kasbon wajib diisi.");
        return;
      }

      const currentUser = requireActiveUserId();
      if (!currentUser) return;
      const currentEntity = selectedEntityId ?? entityCtx?.entity_id;

      if (isEdit && formData.id) {
        // update header kasbon
        const { error } = await supabase
          .from("kasbon")
          .update({
            tanggal: formData.tanggal,              // ✅ pakai formData.tanggal
            waktu: formData.waktu,                  // ✅ pakai formData.waktu
            keterangan: formData.keterangan,        // ✅ pakai formData.keterangan
            jumlah_kasbon: Number(formData.jumlah_kasbon),
            status: formData.status,                // ✅ kalau mau tetap simpan status dari form
            entity_id: currentEntity,
            updated_at: new Date().toISOString(),
          })
          .eq("id", formData.id)
          .eq("entity_id", currentEntity);


        if (error) throw error;

        // update kas_harian terkait
        const { error: upkErr } = await supabase
          .from("kas_harian")
          .update({
            tanggal: formData.tanggal,
            waktu: formData.waktu,
            keterangan: formData.keterangan,
            nominal: Number(formData.jumlah_kasbon),
            entity_id: currentEntity, // ✅ ikut simpan entity
            updated_at: new Date().toISOString(),
          })
          .eq("sumber_tabel", "kasbon")
          .eq("bukti_transaksi", formData.no_kasbon);
          

        if (upkErr) console.warn("Gagal update kas_harian kasbon:", upkErr.message);

        alert("Kasbon berhasil diupdate.");
      } else {
        // insert new: generate nomor jika kosong
        let finalNo = (formData.no_kasbon || "").trim();
        if (!finalNo) {
          const res = await insertWithAutoNomor({
            table: "kasbon",
            prefix: "CA",
            nomorField: "no_kasbon",
            data: {},
            previewOnly: true,
            tanggal: formData.tanggal,
            monthlyReset: true,
          });

          if (!res.success) throw new Error(res.error || "Gagal generate nomor kasbon");
          finalNo = res.nomor!;
        }

        // insert header kasbon
        const { data: insertData, error } = await supabase
          .from("kasbon")
          .insert({
            tanggal: formData.tanggal,
            waktu: formData.waktu,
            no_kasbon: finalNo,
            keterangan: `Kasbon: ${formData.keterangan || ""}`,
            jumlah_kasbon: Number(formData.jumlah_kasbon),
            jumlah_realisasi: 0,
            status: "BELUM REALISASI",
            user_id: currentUser,
            entity_id: currentEntity, // ✅ simpan entity
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .select("*")
          .single();

        if (error) throw error;

        const newKasbon: KasbonRow = insertData as KasbonRow;

        // insert kas_harian debet row
        const payloadKas = {
          tanggal: formData.tanggal,
          waktu: formData.waktu,
          bukti_transaksi: newKasbon.no_kasbon,
          keterangan: `Kasbon: ${formData.keterangan || ""}`,
          jenis_transaksi: "kredit",
          nominal: Number(formData.jumlah_kasbon),
          saldo_awal: 0,
          saldo_akhir: 0,
          user_id: currentUser,
          sumber_id: newKasbon.id,
          sumber_tabel: "kasbon",
          entity_id: currentEntity, // ✅ ikut simpan entity
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const { error: insertKasErr } = await supabase.from("kas_harian").insert(payloadKas);
        if (insertKasErr) console.warn("Gagal simpan kas_harian saat tambah kasbon:", insertKasErr.message);

        alert(`Kasbon berhasil dibuat: ${newKasbon.no_kasbon}`);
      }

      setShowForm(false);
      setFormData(defaultForm);
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      alert("Gagal simpan kasbon: " + message);
    } finally {
      setIsSaving(false);
    }
  };

    // ------------------------------------------------------------------------------------
  // Hapus kasbon banyak → realisasi → kas_harian lengkap
  // ------------------------------------------------------------------------------------
  const handleDeleteSelected = async () => {
    if (selected.length === 0) return alert("Pilih data terlebih dahulu!");
    const convertedRows = data.filter(
      (r) => selected.includes(r.id) && r.status === "JADI UANG SAKU"
    );
    if (convertedRows.length > 0) {
      alert(
        `Kasbon ${convertedRows.map((r) => r.no_kasbon).join(", ")} sudah dikonversi menjadi Uang Saku Driver. Batalkan konversi (tombol ↺) terlebih dahulu sebelum menghapus.`
      );
      return;
    }
    if (!confirm("Yakin ingin hapus data terpilih?")) return;

    try {
      // 1️⃣ Ambil list kasbon terpilih
      const { data: kasbonRows } = await supabase
        .from("kasbon")
        .select("id")
        .in("id", selected);

      const kasbonIds = kasbonRows?.map((r) => r.id) ?? [];

      // 2️⃣ Ambil semua realisasi terkait
      const { data: realisasiRows } = await supabase
        .from("kasbon_realisasi")
        .select("id, kasbon_id")
        .in("kasbon_id", kasbonIds);

      const realIds = realisasiRows?.map((r) => r.id) ?? [];

      // 3️⃣ HAPUS REALISASI dari tabel kasbon_realisasi
      await supabase
        .from("kasbon_realisasi")
        .delete()
        .in("kasbon_id", kasbonIds)
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity

      // 4️⃣ Hapus kas_harian → realisasi item
      if (realIds.length > 0) {
        await supabase
          .from("kas_harian")
          .delete()
          .eq("sumber_tabel", "kasbon_realisasi_item")
          .in("sumber_id", realIds)
          .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity
      }

      // 5️⃣ Hapus kas_harian → realisasi header
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .in("sumber_id", kasbonIds)
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity

      // 6️⃣ Hapus kas_harian → sisa kasbon
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .in("sumber_id", kasbonIds)
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity

      // 7️⃣ Hapus kas_harian → header kasbon (kredit awal)
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon")
        .in("sumber_id", kasbonIds)
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity

      // 8️⃣ Hapus kasbon (header)
      await supabase.from("kasbon").delete().in("id", kasbonIds).eq("entity_id", selectedEntityId ?? entityCtx?.entity_id); // ✅ filter entity

      alert("Kasbon berhasil dihapus.");

      setSelected([]);
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal hapus: " + msg);
    }
  };

    // ------------------------------------------------------------------------------------
  // HAPUS KASBON → hapus realisasi → hapus kas_harian terkait semuanya
  // ------------------------------------------------------------------------------------
  const handleDeleteSingle = async (row: KasbonRow) => {
    if (row.status === "JADI UANG SAKU") {
      alert(
        `Kasbon ${row.no_kasbon} sudah dikonversi menjadi Uang Saku (${row.no_uang_saku || ""}). Batalkan konversi terlebih dahulu.`
      );
      return;
    }
    if (!confirm("Yakin ingin hapus kasbon ini?")) return;

    try {
      // 1️⃣ Ambil semua realisasi yang terkait kasbon ini
      const { data: realisasiRows } = await supabase
        .from("kasbon_realisasi")
        .select("id")
        .eq("kasbon_id", row.id);

      const realIds = (realisasiRows || []).map((r) => r.id);

      // 2️⃣ Hapus realisasi dari tabel kasbon_realisasi
      await supabase.from("kasbon_realisasi").delete().eq("kasbon_id", row.id);

      // 3️⃣ Hapus baris kas_harian untuk setiap realisasi (item)
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_item")
        .in("sumber_id", realIds);

      // 4️⃣ Hapus kas_harian realisasi header
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .eq("sumber_id", row.id);

      // 5️⃣ Hapus kas_harian untuk sisa kasbon
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .eq("sumber_id", row.id);

      // 6️⃣ Hapus kas_harian untuk header kasbon (debet awal kasbon)
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon")
        .eq("sumber_id", row.id);

      // 7️⃣ Hapus record kasbon utama
      await supabase.from("kasbon").delete().eq("id", row.id);

      alert("Kasbon berhasil dihapus.");

      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal hapus kasbon: " + msg);
    }
  };

      //// ------------------------------------------------------------------------------------
    // HAPUS REALISASI KASBON → WAJIB hapus baris kas_harian yang terkait realisasi tsb
    // ------------------------------------------------------------------------------------

    //-- handlefetch --- //
    const fetchRealisasi = async (kasbonId: number) => {
    const { data: rows, error } = await supabase
      .from("kasbon_realisasi")
      .select("*")
      .eq("kasbon_id", kasbonId)
      .order("id"); // urut sesuai input

    if (error) {
      console.error("Gagal fetch realisasi:", error);
      return;
    }

    // akun lawan tersimpan di kas_harian_detail (baris kas_harian realisasi item)
    const { data: khRows } = await supabase
      .from("kas_harian")
      .select("sumber_id, kas_harian_detail(account_id)")
      .eq("sumber_tabel", "kasbon_realisasi_item")
      .in("sumber_id", (rows || []).map((r) => r.id));

    const accBySumber = new Map<number, string>();
    for (const kh of (khRows || []) as {
      sumber_id: number;
      kas_harian_detail?: { account_id: string }[];
    }[]) {
      const acc = kh.kas_harian_detail?.[0]?.account_id;
      if (acc) accBySumber.set(kh.sumber_id, acc);
    }

    setRealisasiRows(
      (rows || []).map((r) => ({
        id: r.id,
        keterangan: r.keterangan || "",
        nominal: r.nominal,
        account_id: accBySumber.get(r.id),
      }))
    );
  };

  // ---------- REAlISASI ----------
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("accounts")
        .select("id, code, name")
        .eq("is_active", true)
        .order("code");
      setCoaList((data || []) as { id: string; code: string; name: string }[]);
    })();
  }, []);

  const coaOptions = coaList.map((c) => ({
    value: c.id,
    label: `${c.code} ${c.name}`,
    searchText: `${c.code} ${c.name}`,
  }));

  const openRealisasiForm = async () => {
    // load kasbon REGULER yang belum selesai / belum dikembalikan
    try {
      const { data: rows, error } = await supabase
        .from("kasbon")
        .select("*")
        .neq("jenis_kasbon", "UANG_SAKU")
        .not("status", "in", '("SELESAI","DIKEMBALIKAN","JADI UANG SAKU")')
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id) // ✅ filter outlet
        .order("tanggal", { ascending: false });
      if (error) throw error;
      setRealisasiKasbonList((rows || []) as KasbonRow[]);
      setSelectedKasbonForRealisasi(null);
      setRealisasiRows([]);
      setTanggalRealisasi(getTodayLocal());
      setShowRealisasi(true);
    } catch (err) {
      console.error(err);
      alert("Gagal ambil list kasbon untuk realisasi.");
    }
  };

  const addRealisasiRow = () => {
    setRealisasiRows((prev) => [...prev, { keterangan: "", nominal: 0 }]);
  };

  const updateRealisasiRow = (idx: number, data: Partial<{ keterangan: string; nominal: number; tanggal: string; account_id: string }>) => {
    setRealisasiRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...data } : r)));
  };

  const removeRealisasiRow = (idx: number) => {
    setRealisasiRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const totalRealisasi = realisasiRows.reduce((s, r) => s + (Number(r.nominal) || 0), 0);

  const [tanggalRealisasi, setTanggalRealisasi] = useState<string>("");

  //--- save ---
  const handleSaveRealisasi = async () => {
    if (isSaving) return;
    if (!selectedKasbonForRealisasi?.id) return alert("Pilih kasbon dulu.");
    if (realisasiRows.length === 0) return alert("Tambahkan baris realisasi.");
    const missingAcc = realisasiRows.filter((r) => !r.account_id);
    if (missingAcc.length) return alert("Lengkapi akun lawan untuk semua baris realisasi.");

    setIsSaving(true);

    try {
      const kasbonId = selectedKasbonForRealisasi.id;
      const kasbonNo = selectedKasbonForRealisasi.no_kasbon!;
      const jumlahKasbon = selectedKasbonForRealisasi.jumlah_kasbon!;
      const totalRealisasi = realisasiRows.reduce((a, b) => a + (b.nominal || 0), 0);

      const now = new Date();
      const waktuNow = now.toTimeString().slice(0, 8);
      const userId = requireActiveUserId();
      if (!userId) return;

      // ambil tanggal realisasi dari state, fallback ke hari ini
      const tanggalHeader: string =
        tanggalRealisasi && tanggalRealisasi.trim() !== ""
          ? tanggalRealisasi
          : now.toISOString().slice(0, 10);

      // pastikan entity ada
      const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
      if (!targetEntity) {
        alert("Entity tidak ditemukan, silakan login ulang.");
        return;
      }

      // ambil realisasi lama
      const { data: oldRows } = await supabase
        .from("kasbon_realisasi")
        .select("id")
        .eq("kasbon_id", kasbonId);

      const oldIds = oldRows?.map((x) => x.id) || [];

      // hapus realisasi lama
      await supabase.from("kasbon_realisasi").delete().eq("kasbon_id", kasbonId).eq("entity_id", targetEntity);

      // hapus kas_harian realisasi lama
      await supabase
        .from("kas_harian")
        .delete()
        .in("sumber_id", oldIds)
        .eq("sumber_tabel", "kasbon_realisasi_item")
        .eq("entity_id", targetEntity);

      // hapus header kasbon & sisa kasbon lama
      await supabase.from("kas_harian").delete().eq("sumber_tabel", "kasbon_realisasi_header").eq("sumber_id", kasbonId).eq("entity_id", targetEntity);
      await supabase.from("kas_harian").delete().eq("sumber_tabel", "kasbon_realisasi_sisa").eq("sumber_id", kasbonId).eq("entity_id", targetEntity);

      // hitung kasbon - realisasi (Opsi B: header = bagian kasbon terpakai; sisa = uang tunai kembali)
      // debetKasbon + sisaKasbon selalu = jumlahKasbon, sehingga net Kas Harian = +(sisa) atau -(over)
      const debetKasbon = Math.min(jumlahKasbon, totalRealisasi);
      const sisaKasbon = Math.max(jumlahKasbon - totalRealisasi, 0);

      // 1️⃣ INSERT KASBON (DEBET)
      await supabase.from("kas_harian").insert({
        tanggal: tanggalHeader,
        waktu: waktuNow,
        bukti_transaksi: kasbonNo,
        keterangan: `Realisasi Kasbon ${kasbonNo}`,
        jenis_transaksi: "debet",
        nominal: debetKasbon,
        user_id: String(userId),
        sumber_tabel: "kasbon_realisasi_header",
        sumber_id: kasbonId,
        entity_id: targetEntity,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      });

      // 2️⃣ INSERT SISA KASBON (DEBET)
      if (sisaKasbon > 0) {
        await supabase.from("kas_harian").insert({
          tanggal: tanggalHeader,
          waktu: waktuNow,
          bukti_transaksi: kasbonNo,
          keterangan: `Sisa Kasbon ${kasbonNo}`,
          jenis_transaksi: "debet",
          nominal: sisaKasbon,
          user_id: String(userId),
          sumber_tabel: "kasbon_realisasi_sisa",
          sumber_id: kasbonId,
          entity_id: targetEntity,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        });
      }

      // 3️⃣ INSERT REALISASI (KREDIT)
      for (const r of realisasiRows) {
        const { data: inserted } = await supabase
          .from("kasbon_realisasi")
          .insert({
            kasbon_id: kasbonId,
            tanggal: tanggalHeader,
            keterangan: r.keterangan,
            nominal: r.nominal,
            no_kasbon: kasbonNo,
            entity_id: targetEntity,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          })
          .select("*")
          .single();

        const { data: khItem } = await supabase
          .from("kas_harian")
          .insert({
            tanggal: tanggalHeader,
            waktu: waktuNow,
            bukti_transaksi: kasbonNo,
            keterangan: r.keterangan,
            jenis_transaksi: "kredit",
            nominal: r.nominal,
            user_id: String(userId),
            sumber_tabel: "kasbon_realisasi_item",
            sumber_id: inserted.id,
            entity_id: targetEntity,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          })
          .select("id")
          .single();

        // akun lawan per baris realisasi (pilihan user)
        if (khItem && r.account_id) {
          await supabase.from("kas_harian_detail").insert({
            kas_harian_id: khItem.id,
            keterangan: r.keterangan,
            nominal: r.nominal,
            account_id: r.account_id,
            entity_id: targetEntity,
            created_at: now.toISOString(),
          });
        }
      }

      // Rebuild jurnal SETELAH semua akun lawan tersimpan.
      // Trigger rebuild saat insert berjalan SEBELUM detail baris itu
      // dimasukkan, sehingga baris terakhir jatuh ke fallback (610099).
      // Paksa rebuild akhir agar semua baris memakai akun pilihan user.
      try {
        await supabase.rpc("_rebuild_kas_doc_journal", {
          p_bukti: kasbonNo,
          p_tanggal: tanggalHeader,
          p_entity: targetEntity,
        });
      } catch (e) {
        console.warn("Rebuild ulang jurnal kasbon gagal:", e);
      }

      // update header kasbon
      await supabase
        .from("kasbon")
        .update({
          jumlah_realisasi: totalRealisasi,
          tanggal_realisasi: tanggalHeader,
          waktu: waktuNow,
          status: totalRealisasi === 0 ? "BELUM REALISASI" : "SELESAI",
          updated_at: now.toISOString(),
        })
        .eq("id", kasbonId)
        .eq("entity_id", targetEntity);

      alert("Realisasi berhasil disimpan.");
      setShowRealisasi(false);
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal simpan realisasi: " + msg);
    } finally {
      setIsSaving(false);
    }
  };

  // ---------- edit single kasbon: open in add form or KUS modal ----------
  const handleEdit = (row: KasbonRow) => {
    if (row.jenis_kasbon === "UANG_SAKU") {
      openKusModal("edit_kus", row);
      return;
    }
    openAddForm(row);
  };

  // ---------- EDIT REALISASI: buka modal realisasi terisi kasbon tsb ----------
  const openEditRealisasi = async (row: KasbonRow) => {
    try {
      // pastikan row muncul di dropdown pemilih kasbon
      setRealisasiKasbonList((prev) =>
        prev.some((r) => r.id === row.id) ? prev : [row, ...prev]
      );
      setSelectedKasbonForRealisasi({ ...row });
      setTanggalRealisasi(row.tanggal_realisasi || getTodayLocal());
      await fetchRealisasi(row.id);
      setShowRealisasi(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal buka realisasi: " + msg);
    }
  };

  // ---------- KASBON UANG SAKU (KUS-) & JADIKAN UANG SAKU (US...) ----------
  const getKusPrefix = (targetEntity?: string | null) => {
    if (entityCtx?.tipe === "outlet") return `${entityCtx.kode}-KUS-`;
    if (targetEntity && entityCtx && targetEntity !== entityCtx.entity_id) {
      const ent = entities.find((e) => e.id === targetEntity);
      return ent?.kode ? `${ent.kode}-KUS-` : "KUS-";
    }
    return "KUS-";
  };

  const getUsPrefix = (targetEntity?: string | null) => {
    if (entityCtx?.tipe === "outlet") return `${entityCtx.kode}-US`;
    if (targetEntity && entityCtx && targetEntity !== entityCtx.entity_id) {
      const ent = entities.find((e) => e.id === targetEntity);
      return ent?.kode ? `${ent.kode}-US` : "US";
    }
    return "US";
  };

  const openPrintSlipKasbon = (noKasbon: string) => {
    window.open(
      `/cetak-uang-saku?jenis=kasbon&no=${encodeURIComponent(noKasbon)}&autoPrint=true`,
      "_blank"
    );
  };

  const openPrintSlipUangSaku = (noUs: string) => {
    window.open(
      `/cetak-uang-saku?no=${encodeURIComponent(noUs)}&autoPrint=true`,
      "_blank"
    );
  };

  useEffect(() => {
    setKusForm((prev) => ({
      ...prev,
      jumlah: (Number(prev.bbm) || 0) + (Number(prev.uang_makan) || 0) + (Number(prev.parkir) || 0),
    }));
  }, [kusForm.bbm, kusForm.uang_makan, kusForm.parkir]);

  const fetchAvailableSjForKus = async (excludeKasbonId?: number, keepCurrentSj?: KasbonRow) => {
    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
    if (!targetEntity) return;

    const [{ data: rpcRows, error: rpcErr }, { data: activeKus }] = await Promise.all([
      supabase.rpc("get_sj_belum_saku", { entity_filter: targetEntity }),
      supabase
        .from("kasbon")
        .select("id, no_surat_jalan")
        .eq("entity_id", targetEntity)
        .eq("jenis_kasbon", "UANG_SAKU")
        .eq("status", "BELUM REALISASI"),
    ]);

    if (rpcErr) {
      console.error("Gagal ambil daftar SJ aktif:", rpcErr.message);
      setSjList([]);
      return;
    }

    const lockedSj = new Set(
      (activeKus || [])
        .filter((k) => k.id !== excludeKasbonId && k.no_surat_jalan)
        .map((k) => String(k.no_surat_jalan).trim().toLowerCase())
    );

    const available = ((rpcRows || []) as SjOptionRow[]).filter(
      (sj) => !lockedSj.has(String(sj.no_surat_jalan || "").trim().toLowerCase())
    );

    // Pastikan SJ awal dari kasbon yang sedang diedit / dikonversi tetap ada di list pilihan
    if (
      keepCurrentSj?.no_surat_jalan &&
      !available.some((s) => s.no_surat_jalan === keepCurrentSj.no_surat_jalan)
    ) {
      available.unshift({
        no_surat_jalan: keepCurrentSj.no_surat_jalan,
        tanggal_berangkat: keepCurrentSj.tanggal_berangkat || "",
        tanggal_kembali: keepCurrentSj.tanggal_kembali || "",
        driver: keepCurrentSj.driver || "",
        crew: keepCurrentSj.crew || "",
        no_polisi: keepCurrentSj.no_polisi || "",
        kode_unit: keepCurrentSj.kode_unit || "",
        kode_rute: keepCurrentSj.kode_rute || "",
      });
    }

    setSjList(available);
  };

  const openKusModal = async (
    mode: "add_kus" | "edit_kus" | "convert_us",
    row?: KasbonRow
  ) => {
    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
    if (!targetEntity) {
      alert("Entity belum siap, silakan tunggu atau pilih outlet.");
      return;
    }

    const today = getTodayLocal();
    await fetchAvailableSjForKus(row?.id, row);
    setShowSjDropdown(false);
    setSjHighlightIdx(-1);

    if (mode === "add_kus") {
      const prefix = getKusPrefix(targetEntity);
      const preview = await insertWithAutoNomor({
        table: "kasbon",
        prefix,
        nomorField: "no_kasbon",
        data: { entity_id: targetEntity },
        entityId: targetEntity,
        previewOnly: true,
        tanggal: today,
        monthlyReset: true,
      });
      setSourceKasbonForUs(null);
      setSjSearch("");
      setKusForm({
        ...defaultKusForm,
        no_dokumen: preview.nomor || "",
        tanggal: today,
      });
      setKusMode("add_kus");
      return;
    }

    if (mode === "edit_kus" && row) {
      setSourceKasbonForUs(null);
      setSjSearch(row.no_surat_jalan || "");
      setKusForm({
        id: row.id,
        no_dokumen: row.no_kasbon,
        tanggal: row.tanggal || today,
        no_surat_jalan: row.no_surat_jalan || "",
        tanggal_berangkat: row.tanggal_berangkat || "",
        tanggal_kembali: row.tanggal_kembali || "",
        driver: row.driver || "",
        crew: row.crew || "",
        no_polisi: row.no_polisi || "",
        kode_unit: row.kode_unit || "",
        kode_rute: row.kode_rute || "",
        bbm: Number(row.bbm ?? 0),
        uang_makan: Number(row.uang_makan ?? 0),
        parkir: Number(row.parkir ?? 0),
        jumlah: Number(row.jumlah_kasbon ?? 0),
        kartu_etoll: row.kartu_etoll || "",
      });
      setKusMode("edit_kus");
      return;
    }

    if (mode === "convert_us" && row) {
      // Tanggal uang saku default mengikuti tanggal kasbon (bukan hari ini),
      // supaya jejak audit kas harian sejajar dengan kasbon asalnya.
      const convDate = row.tanggal || today;
      const usPrefix = getUsPrefix(targetEntity);
      const previewUs = await insertWithAutoNomor({
        table: "uang_saku_driver",
        prefix: usPrefix,
        nomorField: "no_uang_saku",
        data: { entity_id: targetEntity },
        entityId: targetEntity,
        previewOnly: true,
        tanggal: convDate,
      });
      setSourceKasbonForUs(row);
      setSjSearch(row.no_surat_jalan || "");
      setKusForm({
        id: row.id,
        no_dokumen: previewUs.nomor || "",
        tanggal: convDate,
        no_surat_jalan: row.no_surat_jalan || "",
        tanggal_berangkat: row.tanggal_berangkat || "",
        tanggal_kembali: row.tanggal_kembali || "",
        driver: row.driver || "",
        crew: row.crew || "",
        no_polisi: row.no_polisi || "",
        kode_unit: row.kode_unit || "",
        kode_rute: row.kode_rute || "",
        bbm: Number(row.bbm ?? 0),
        uang_makan: Number(row.uang_makan ?? 0),
        parkir: Number(row.parkir ?? 0),
        jumlah: Number(row.jumlah_kasbon ?? 0),
        kartu_etoll: row.kartu_etoll || "",
      });
      setKusMode("convert_us");
    }
  };

  const closeKusModal = () => {
    setKusMode(null);
    setSourceKasbonForUs(null);
    setKusForm(defaultKusForm);
    setSjSearch("");
    setShowSjDropdown(false);
    setSjHighlightIdx(-1);
  };

  const handleSelectSjInKus = (sj: SjOptionRow) => {
    setKusForm((prev) => ({
      ...prev,
      no_surat_jalan: sj.no_surat_jalan || "",
      tanggal_berangkat: sj.tanggal_berangkat || "",
      tanggal_kembali: sj.tanggal_kembali || "",
      driver: sj.driver || "",
      crew: sj.crew || "",
      no_polisi: sj.no_polisi || "",
      kode_unit: sj.kode_unit || "",
      kode_rute: sj.kode_rute || "",
    }));
    setSjSearch(sj.no_surat_jalan || "");
    setShowSjDropdown(false);
  };

  // Daftar Kasbon Uang Saku aktif lain milik driver yang sedang dipilih (banner info non-blocking)
  const activeDriverKusList = data.filter((r) => {
    if (r.jenis_kasbon !== "UANG_SAKU" || r.status !== "BELUM REALISASI") return false;
    if (!kusForm.driver || !r.driver) return false;
    if (kusForm.id && r.id === kusForm.id) return false;
    return r.driver.trim().toLowerCase() === kusForm.driver.trim().toLowerCase();
  });

  const handleSubmitKusModal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving || !kusMode) return;

    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
    if (!targetEntity) {
      alert("Entity tidak ditemukan, silakan login ulang.");
      return;
    }

    const wajibFields: { key: keyof KusFormState; label: string }[] = [
      { key: "tanggal", label: kusMode === "convert_us" ? "Tanggal Uang Saku" : "Tanggal Kasbon" },
      { key: "no_surat_jalan", label: "No Surat Jalan" },
      { key: "driver", label: "Driver" },
      { key: "no_polisi", label: "No Polisi" },
      { key: "kode_rute", label: "Kode Rute" },
      { key: "tanggal_berangkat", label: "Tanggal Berangkat" },
      { key: "tanggal_kembali", label: "Tanggal Kembali" },
    ];
    for (const f of wajibFields) {
      const val = kusForm[f.key];
      if (!val || String(val).trim() === "") {
        alert(`${f.label} wajib diisi (pilih No Surat Jalan dari daftar).`);
        return;
      }
    }

    const totalNominal =
      (Number(kusForm.bbm) || 0) + (Number(kusForm.uang_makan) || 0) + (Number(kusForm.parkir) || 0);
    if (totalNominal <= 0) {
      alert("Nominal BBM / Uang Makan / Parkir harus lebih dari Rp 0.");
      return;
    }

    if (kusMode === "convert_us" && sourceKasbonForUs?.tanggal && kusForm.tanggal < sourceKasbonForUs.tanggal) {
      alert(
        `Tanggal Uang Saku (${formatTanggal(kusForm.tanggal)}) tidak boleh sebelum tanggal Kasbon dibuat (${formatTanggal(
          sourceKasbonForUs.tanggal
        )}).`
      );
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date();
      const waktuNow = now.toTimeString().slice(0, 8);
      const currentUser = requireActiveUserId();
      if (!currentUser) return;

      // Kunci keras per No Surat Jalan: pastikan SJ belum dipakai di uang_saku_driver atau KUS aktif lain
      const [{ data: existingUs }, { data: existingKus }] = await Promise.all([
        supabase
          .from("uang_saku_driver")
          .select("id, no_uang_saku")
          .eq("entity_id", targetEntity)
          .eq("no_surat_jalan", kusForm.no_surat_jalan)
          .limit(1),
        supabase
          .from("kasbon")
          .select("id, no_kasbon")
          .eq("entity_id", targetEntity)
          .eq("jenis_kasbon", "UANG_SAKU")
          .eq("status", "BELUM REALISASI")
          .eq("no_surat_jalan", kusForm.no_surat_jalan),
      ]);

      if (existingUs && existingUs.length > 0) {
        alert(
          `No. Surat Jalan ${kusForm.no_surat_jalan} sudah tercatat di Uang Saku Driver (${existingUs[0].no_uang_saku}).`
        );
        return;
      }
      const otherKus = (existingKus || []).filter((k) => k.id !== kusForm.id);
      if (otherKus.length > 0) {
        alert(
          `No. Surat Jalan ${kusForm.no_surat_jalan} sudah dikunci oleh Kasbon Uang Saku aktif (${otherKus[0].no_kasbon}).`
        );
        return;
      }

      const tglBerangkatFmt = formatTanggal(kusForm.tanggal_berangkat);
      const ketKus = `Kasbon Uang Saku: ${kusForm.driver}; ${kusForm.no_polisi}; ${kusForm.no_surat_jalan}; ${tglBerangkatFmt}; ${kusForm.kode_rute}`;

      if (kusMode === "add_kus") {
        const prefix = getKusPrefix(targetEntity);
        const gen = await insertWithAutoNomor({
          table: "kasbon",
          prefix,
          nomorField: "no_kasbon",
          data: { entity_id: targetEntity },
          entityId: targetEntity,
          previewOnly: true,
          tanggal: kusForm.tanggal,
          monthlyReset: true,
        });
        if (!gen.success || !gen.nomor) {
          throw new Error(gen.error || "Gagal membuat nomor KUS-");
        }
        const finalNo = gen.nomor;

        const { data: insertedKb, error: kbErr } = await supabase
          .from("kasbon")
          .insert({
            tanggal: kusForm.tanggal,
            waktu: waktuNow,
            no_kasbon: finalNo,
            keterangan: ketKus,
            jumlah_kasbon: totalNominal,
            jumlah_realisasi: 0,
            status: "BELUM REALISASI",
            user_id: currentUser,
            entity_id: targetEntity,
            jenis_kasbon: "UANG_SAKU",
            no_surat_jalan: kusForm.no_surat_jalan,
            tanggal_berangkat: kusForm.tanggal_berangkat,
            tanggal_kembali: kusForm.tanggal_kembali,
            driver: kusForm.driver,
            crew: kusForm.crew || null,
            no_polisi: kusForm.no_polisi,
            kode_unit: kusForm.kode_unit || null,
            kode_rute: kusForm.kode_rute,
            bbm: Number(kusForm.bbm) || 0,
            uang_makan: Number(kusForm.uang_makan) || 0,
            parkir: Number(kusForm.parkir) || 0,
            kartu_etoll: kusForm.kartu_etoll || null,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          })
          .select("*")
          .single();
        if (kbErr) throw kbErr;

        const { error: khErr } = await supabase.from("kas_harian").insert({
          tanggal: kusForm.tanggal,
          waktu: waktuNow,
          bukti_transaksi: finalNo,
          keterangan: ketKus,
          jenis_transaksi: "kredit",
          nominal: totalNominal,
          saldo_awal: 0,
          saldo_akhir: 0,
          user_id: currentUser,
          sumber_id: insertedKb.id,
          sumber_tabel: "kasbon",
          entity_id: targetEntity,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        });
        if (khErr) throw khErr;

        closeKusModal();
        await fetchData();
        window.dispatchEvent(new Event("refresh-kas-harian"));

        if (window.confirm(`Kasbon Uang Saku ${finalNo} berhasil disimpan. Cetak Bukti Kasbon?`)) {
          openPrintSlipKasbon(finalNo);
        }
        return;
      }

      if (kusMode === "edit_kus" && kusForm.id) {
        const { error: upKbErr } = await supabase
          .from("kasbon")
          .update({
            tanggal: kusForm.tanggal,
            waktu: waktuNow,
            keterangan: ketKus,
            jumlah_kasbon: totalNominal,
            no_surat_jalan: kusForm.no_surat_jalan,
            tanggal_berangkat: kusForm.tanggal_berangkat,
            tanggal_kembali: kusForm.tanggal_kembali,
            driver: kusForm.driver,
            crew: kusForm.crew || null,
            no_polisi: kusForm.no_polisi,
            kode_unit: kusForm.kode_unit || null,
            kode_rute: kusForm.kode_rute,
            bbm: Number(kusForm.bbm) || 0,
            uang_makan: Number(kusForm.uang_makan) || 0,
            parkir: Number(kusForm.parkir) || 0,
            kartu_etoll: kusForm.kartu_etoll || null,
            updated_at: now.toISOString(),
          })
          .eq("id", kusForm.id)
          .eq("entity_id", targetEntity);
        if (upKbErr) throw upKbErr;

        const { error: upKhErr } = await supabase
          .from("kas_harian")
          .update({
            tanggal: kusForm.tanggal,
            waktu: waktuNow,
            keterangan: ketKus,
            nominal: totalNominal,
            updated_at: now.toISOString(),
          })
          .eq("sumber_tabel", "kasbon")
          .eq("sumber_id", kusForm.id)
          .eq("entity_id", targetEntity);
        if (upKhErr) throw upKhErr;

        const savedNo = kusForm.no_dokumen;
        closeKusModal();
        await fetchData();
        window.dispatchEvent(new Event("refresh-kas-harian"));

        if (window.confirm(`Kasbon Uang Saku ${savedNo} berhasil diupdate. Cetak Bukti Kasbon?`)) {
          openPrintSlipKasbon(savedNo);
        }
        return;
      }

      if (kusMode === "convert_us" && sourceKasbonForUs) {
        const usPrefix = getUsPrefix(targetEntity);
        const genUs = await insertWithAutoNomor({
          table: "uang_saku_driver",
          prefix: usPrefix,
          nomorField: "no_uang_saku",
          data: { entity_id: targetEntity },
          entityId: targetEntity,
          previewOnly: true,
          tanggal: kusForm.tanggal,
        });
        if (!genUs.success || !genUs.nomor) {
          throw new Error(genUs.error || "Gagal membuat nomor Uang Saku Driver");
        }
        const finalNoUs = genUs.nomor;
        const pokokKasbon = Number(sourceKasbonForUs.jumlah_kasbon) || 0;
        const debetHeader = Math.min(pokokKasbon, totalNominal);
        const sisaKasbon = Math.max(pokokKasbon - totalNominal, 0);

        // 1. Insert baris resmi ke uang_saku_driver (agar otomatis nyambung ke Premi Driver)
        const { data: insertedUs, error: usErr } = await supabase
          .from("uang_saku_driver")
          .insert({
            tanggal: kusForm.tanggal,
            no_uang_saku: finalNoUs,
            no_surat_jalan: kusForm.no_surat_jalan,
            tanggal_berangkat: kusForm.tanggal_berangkat,
            tanggal_kembali: kusForm.tanggal_kembali,
            driver: kusForm.driver,
            crew: kusForm.crew || "",
            no_polisi: kusForm.no_polisi,
            kode_unit: kusForm.kode_unit || "",
            kode_rute: kusForm.kode_rute,
            bbm: Number(kusForm.bbm) || 0,
            uang_makan: Number(kusForm.uang_makan) || 0,
            parkir: Number(kusForm.parkir) || 0,
            jumlah: totalNominal,
            kartu_etoll: kusForm.kartu_etoll || "",
            entity_id: targetEntity,
          })
          .select("id")
          .single();
        if (usErr || !insertedUs?.id) throw usErr || new Error("Gagal menyimpan uang_saku_driver");

        // 2. Insert pasangan baris di kas_harian (pola Opsi B dengan bukti_transaksi = finalNoUs)
        const { error: khHdrErr } = await supabase.from("kas_harian").insert({
          tanggal: kusForm.tanggal,
          waktu: waktuNow,
          bukti_transaksi: finalNoUs,
          keterangan: `Realisasi Kasbon Uang Saku ${sourceKasbonForUs.no_kasbon} (→ ${finalNoUs})`,
          kategori: "REALISASI_KASBON_SAKU",
          jenis_transaksi: "debet",
          nominal: debetHeader,
          saldo_awal: 0,
          saldo_akhir: 0,
          user_id: currentUser,
          sumber_tabel: "kasbon_realisasi_header",
          sumber_id: sourceKasbonForUs.id,
          entity_id: targetEntity,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        });
        if (khHdrErr) throw khHdrErr;

        if (sisaKasbon > 0) {
          const { error: khSisaErr } = await supabase.from("kas_harian").insert({
            tanggal: kusForm.tanggal,
            waktu: waktuNow,
            bukti_transaksi: finalNoUs,
            keterangan: `Sisa Kasbon Uang Saku ${sourceKasbonForUs.no_kasbon} (→ ${finalNoUs})`,
            jenis_transaksi: "debet",
            nominal: sisaKasbon,
            saldo_awal: 0,
            saldo_akhir: 0,
            user_id: currentUser,
            sumber_tabel: "kasbon_realisasi_sisa",
            sumber_id: sourceKasbonForUs.id,
            entity_id: targetEntity,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          });
          if (khSisaErr) throw khSisaErr;
        }

        const ketUs = `Uang Saku Driver ${kusForm.driver}; ${kusForm.no_polisi}; ${kusForm.no_surat_jalan}; ${tglBerangkatFmt}; ${kusForm.kode_rute} (dari ${sourceKasbonForUs.no_kasbon})`;
        const { data: insertedKasUs, error: khUsErr } = await supabase
          .from("kas_harian")
          .insert({
            tanggal: kusForm.tanggal,
            waktu: waktuNow,
            bukti_transaksi: finalNoUs,
            keterangan: ketUs,
            kategori: "UANG_SAKU",
            jenis_transaksi: "kredit",
            nominal: totalNominal,
            saldo_awal: 0,
            saldo_akhir: 0,
            user_id: currentUser,
            sumber_tabel: "uang_saku_driver",
            sumber_id: insertedUs.id,
            entity_id: targetEntity,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          })
          .select("id")
          .single();
        if (khUsErr || !insertedKasUs?.id) throw khUsErr || new Error("Gagal menyimpan kas_harian uang saku");

        await supabase
          .from("uang_saku_driver")
          .update({ id_kas_harian: insertedKasUs.id })
          .eq("id", insertedUs.id);

        // 3. Pastikan jurnal reklasifikasi (Dr Uang Muka Sangu 113003 / Cr Cash Advance 111002 + selisih kas bila ada) terbentuk
        try {
          await supabase.rpc("_rebuild_kas_doc_journal", {
            p_bukti: finalNoUs,
            p_tanggal: kusForm.tanggal,
            p_entity: targetEntity,
          });
        } catch (e) {
          console.warn("Rebuild jurnal konversi uang saku gagal:", e);
        }

        // 4. Update status kasbon asal -> JADI UANG SAKU
        const { error: upSrcErr } = await supabase
          .from("kasbon")
          .update({
            status: "JADI UANG SAKU",
            tanggal_realisasi: kusForm.tanggal,
            waktu: waktuNow,
            jumlah_realisasi: totalNominal,
            uang_saku_id: insertedUs.id,
            no_uang_saku: finalNoUs,
            no_surat_jalan: kusForm.no_surat_jalan,
            tanggal_berangkat: kusForm.tanggal_berangkat,
            tanggal_kembali: kusForm.tanggal_kembali,
            driver: kusForm.driver,
            crew: kusForm.crew || null,
            no_polisi: kusForm.no_polisi,
            kode_unit: kusForm.kode_unit || null,
            kode_rute: kusForm.kode_rute,
            bbm: Number(kusForm.bbm) || 0,
            uang_makan: Number(kusForm.uang_makan) || 0,
            parkir: Number(kusForm.parkir) || 0,
            kartu_etoll: kusForm.kartu_etoll || null,
            keterangan: `${ketKus} (→ ${finalNoUs})`,
            updated_at: now.toISOString(),
          })
          .eq("id", sourceKasbonForUs.id)
          .eq("entity_id", targetEntity);
        if (upSrcErr) throw upSrcErr;

        closeKusModal();
        await fetchData();
        window.dispatchEvent(new Event("refresh-kas-harian"));

        if (
          window.confirm(
            `Kasbon ${sourceKasbonForUs.no_kasbon} berhasil dijadikan Uang Saku Driver ${finalNoUs}. Cetak Bukti Uang Saku Driver?`
          )
        ) {
          openPrintSlipUangSaku(finalNoUs);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal menyimpan Kasbon Uang Saku: " + msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelKonversiUangSaku = async (row: KasbonRow) => {
    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
    if (!targetEntity) return;

    // Pastikan belum dipakai di Premi Driver
    if (row.no_surat_jalan) {
      const { data: premiRows } = await supabase
        .from("premi_driver")
        .select("id, no_premi_driver")
        .eq("entity_id", targetEntity)
        .eq("no_surat_jalan", row.no_surat_jalan)
        .limit(1);
      if (premiRows && premiRows.length > 0) {
        alert(
          `Tidak dapat membatalkan konversi karena Surat Jalan ${row.no_surat_jalan} sudah diproses di Premi Driver (${premiRows[0].no_premi_driver}).`
        );
        return;
      }
    }

    if (
      !confirm(
        `Yakin batalkan konversi ${row.no_kasbon} → ${row.no_uang_saku || "Uang Saku"}? Data Uang Saku Driver & jurnal konversinya akan dihapus, dan kasbon kembali ke status BELUM REALISASI.`
      )
    ) {
      return;
    }

    try {
      if (row.uang_saku_id) {
        await supabase
          .from("kas_harian")
          .delete()
          .eq("sumber_tabel", "uang_saku_driver")
          .eq("sumber_id", row.uang_saku_id)
          .eq("entity_id", targetEntity);

        await supabase
          .from("uang_saku_driver")
          .delete()
          .eq("id", row.uang_saku_id)
          .eq("entity_id", targetEntity);
      }

      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .eq("sumber_id", row.id)
        .eq("entity_id", targetEntity);

      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .eq("sumber_id", row.id)
        .eq("entity_id", targetEntity);

      const tglBerangkatFmt = row.tanggal_berangkat ? formatTanggal(row.tanggal_berangkat) : "";
      const restoredKet = row.driver
        ? `Kasbon Uang Saku: ${row.driver}; ${row.no_polisi || ""}; ${row.no_surat_jalan || ""}; ${tglBerangkatFmt}; ${row.kode_rute || ""}`
        : row.keterangan || "";

      await supabase
        .from("kasbon")
        .update({
          jumlah_realisasi: 0,
          tanggal_realisasi: null,
          status: "BELUM REALISASI",
          uang_saku_id: null,
          no_uang_saku: null,
          keterangan: restoredKet,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .eq("entity_id", targetEntity);

      alert("Konversi Uang Saku dibatalkan, kasbon kembali ke BELUM REALISASI.");
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal membatalkan konversi Uang Saku: " + msg);
    }
  };

  // ---------- KEMBALIKAN DANA PENUH (100% kembali ke kas tanpa belanja) ----------
  const getTodayLocal = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
  };

  const openKembalikanModal = (row: KasbonRow, presetDate?: string) => {
    const today = getTodayLocal();
    const initialDate =
      presetDate && presetDate.trim() !== ""
        ? presetDate
        : row.tanggal && row.tanggal > today
        ? row.tanggal
        : today;
    setKasbonToReturn(row);
    setTanggalKembali(initialDate);
    setCatatanKembali("");
    setShowKembalikan(true);
  };

  const handleSaveKembalikan = async () => {
    if (isSaving || !kasbonToReturn) return;
    if (!tanggalKembali || !tanggalKembali.trim()) {
      alert("Tanggal pengembalian wajib diisi.");
      return;
    }
    if (kasbonToReturn.tanggal && tanggalKembali < kasbonToReturn.tanggal) {
      alert(
        `Tanggal pengembalian (${formatTanggal(tanggalKembali)}) tidak boleh sebelum tanggal kasbon dibuat (${formatTanggal(
          kasbonToReturn.tanggal
        )}).`
      );
      return;
    }

    const targetEntity = selectedEntityId ?? entityCtx?.entity_id;
    if (!targetEntity) {
      alert("Entity tidak ditemukan, silakan login ulang.");
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date();
      const waktuNow = now.toTimeString().slice(0, 8);
      const userId = requireActiveUserId();
      if (!userId) return;
      const kasbonId = kasbonToReturn.id;
      const kasbonNo = kasbonToReturn.no_kasbon;
      const nominalKembali = Number(kasbonToReturn.jumlah_kasbon) || 0;

      // Bersihkan sisa realisasi lama bila pernah ada
      const { data: oldReal } = await supabase
        .from("kasbon_realisasi")
        .select("id")
        .eq("kasbon_id", kasbonId);
      const oldIds = (oldReal || []).map((x) => x.id);

      await supabase
        .from("kasbon_realisasi")
        .delete()
        .eq("kasbon_id", kasbonId)
        .eq("entity_id", targetEntity);

      if (oldIds.length > 0) {
        await supabase
          .from("kas_harian")
          .delete()
          .eq("sumber_tabel", "kasbon_realisasi_item")
          .in("sumber_id", oldIds)
          .eq("entity_id", targetEntity);
      }
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .eq("sumber_id", kasbonId)
        .eq("entity_id", targetEntity);
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .eq("sumber_id", kasbonId)
        .eq("entity_id", targetEntity);

      const ketKembali = catatanKembali.trim()
        ? `Pengembalian Kasbon ${kasbonNo}: ${catatanKembali.trim()}`
        : `Pengembalian Kasbon ${kasbonNo}`;

      // Insert kas masuk (DEBET) pada tanggal pengembalian (kas harian tanggal kasbon awal tetap utuh)
      const { error: khErr } = await supabase.from("kas_harian").insert({
        tanggal: tanggalKembali,
        waktu: waktuNow,
        bukti_transaksi: kasbonNo,
        keterangan: ketKembali,
        jenis_transaksi: "debet",
        nominal: nominalKembali,
        saldo_awal: 0,
        saldo_akhir: 0,
        user_id: userId,
        sumber_tabel: "kasbon_realisasi_sisa",
        sumber_id: kasbonId,
        entity_id: targetEntity,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      });
      if (khErr) throw khErr;

      // Pastikan jurnal pembalik (Dr Kas Shuttle / Cr Cash Advance) terbentuk di tanggal pengembalian
      try {
        await supabase.rpc("_rebuild_kas_doc_journal", {
          p_bukti: kasbonNo,
          p_tanggal: tanggalKembali,
          p_entity: targetEntity,
        });
      } catch (e) {
        console.warn("Rebuild jurnal pengembalian kasbon gagal:", e);
      }

      // Update status kasbon menjadi DIKEMBALIKAN
      const { error: upErr } = await supabase
        .from("kasbon")
        .update({
          jumlah_realisasi: 0,
          tanggal_realisasi: tanggalKembali,
          waktu: waktuNow,
          status: "DIKEMBALIKAN",
          updated_at: now.toISOString(),
        })
        .eq("id", kasbonId)
        .eq("entity_id", targetEntity);
      if (upErr) throw upErr;

      alert(
        `Pengembalian dana kasbon ${kasbonNo} sebesar ${fmtCurrency(nominalKembali)} berhasil dicatat pada tanggal ${formatTanggal(
          tanggalKembali
        )}.`
      );
      setShowKembalikan(false);
      setKasbonToReturn(null);
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal menyimpan pengembalian kasbon: " + msg);
    } finally {
      setIsSaving(false);
    }
  };

  // ---------- BATAL REALISASI / BATAL PENGEMBALIAN: kembalikan ke BELUM REALISASI ----------
  const handleCancelRealisasi = async (row: KasbonRow) => {
    const isDikembalikan = row.status === "DIKEMBALIKAN";
    const confirmMsg = isDikembalikan
      ? `Yakin batalkan pengembalian dana kasbon ${row.no_kasbon}? Catatan kas masuk pengembalian & jurnalnya akan dihapus, dan kasbon kembali ke status BELUM REALISASI.`
      : `Yakin batal realisasi kasbon ${row.no_kasbon}? Seluruh catatan realisasi & jurnalnya dihapus, kasbon kembali ke status BELUM REALISASI.`;
    if (!confirm(confirmMsg)) return;

    try {
      const { data: realisasiRows } = await supabase
        .from("kasbon_realisasi")
        .select("id")
        .eq("kasbon_id", row.id);
      const realIds = (realisasiRows || []).map((r) => r.id);

      await supabase.from("kasbon_realisasi").delete().eq("kasbon_id", row.id);

      if (realIds.length > 0) {
        await supabase
          .from("kas_harian")
          .delete()
          .eq("sumber_tabel", "kasbon_realisasi_item")
          .in("sumber_id", realIds);
      }
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_header")
        .eq("sumber_id", row.id);
      await supabase
        .from("kas_harian")
        .delete()
        .eq("sumber_tabel", "kasbon_realisasi_sisa")
        .eq("sumber_id", row.id);

      await supabase
        .from("kasbon")
        .update({
          jumlah_realisasi: 0,
          tanggal_realisasi: null,
          status: "BELUM REALISASI",
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .eq("entity_id", selectedEntityId ?? entityCtx?.entity_id);

      alert(
        isDikembalikan
          ? "Pengembalian dana dibatalkan, kasbon kembali ke BELUM REALISASI."
          : "Realisasi dibatalkan, kasbon kembali ke BELUM REALISASI."
      );
      fetchData();
      window.dispatchEvent(new Event("refresh-kas-harian"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert("Gagal membatalkan: " + msg);
    }
  };

  // --- format ddmmyy ---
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

  // === HANDLE ESC KEY (TUTUP POPUP KASBON & REALISASI) ===
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;

      // ESC untuk form tambah/edit kasbon
      if (showForm) {
        setShowForm(false);
        setFormData(defaultForm);
        return;
      }

      // ESC untuk popup Kasbon Uang Saku / Jadikan Uang Saku
      if (kusMode) {
        closeKusModal();
        return;
      }

      // ESC untuk popup pengembalian dana
      if (showKembalikan) {
        setShowKembalikan(false);
        setKasbonToReturn(null);
        return;
      }

      // ESC untuk popup realisasi
      if (showRealisasi) {
        setShowRealisasi(false);
        setRealisasiKasbonList([]);
        setSelectedKasbonForRealisasi(null);
        return;
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showForm, showRealisasi, showKembalikan, kusMode]);

  // ---------- render ----------
  return (
    <div className="p-4 bg-white rounded shadow">
      {/* Buttons */}
      <div className="flex pr-8 items-center justify-between gap-3 mb-4">
        <div className="flex gap-2">
          <button
            onClick={() => openAddForm()}
            className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
          >
            <FiPlus /> Tambah
          </button>

          <button
            onClick={() => openKusModal("add_kus")}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700"
          >
            <FiPlus /> Kasbon Uang Saku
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
            onClick={handlePrint}
            className="flex items-center gap-2 bg-orange-500 text-white px-4 py-2 rounded hover:bg-orange-600"
          >
            <FiPrinter /> Cetak
          </button>

          <button
            onClick={openRealisasiForm}
            className="flex items-center gap-2 bg-yellow-500 text-white px-4 py-2 rounded hover:bg-yellow-600"
          >
            Realisasi
          </button>
        </div>

        {/* FILTER OUTLET */}
        {entityCtx?.tipe === "pusat" && (
          <div className="gap-3 flex items-center border p-2 rounded bg-gray-100">
            <label className="mr-2 font-semibold">Filter Outlet</label>
            <select
              value={selectedEntityId ?? ""}
              onChange={(e) => setSelectedEntityId(e.target.value || null)}
              className="border rounded px-2 py-1"
            >
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.nama}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="w-[320px]">
          <input
            placeholder="Cari No Kasbon / Keterangan / Status..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            className="w-full border rounded px-3 py-2"
          />
        </div>
      </div>

      {/* Table */}
      <div className="w-full pr-8 overflow-x-auto">
        <table className="w-full table-auto border border-gray-300 text-sm">
          <thead className="bg-gray-400 text-white">
            <tr>
              <th className="p-2 border text-center w-[36px]">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  onChange={handleSelectAll}
                  checked={selected.length === paginatedData.length && paginatedData.length > 0}
                />
              </th>
              <th className="px-1.5 py-2 border text-center w-px whitespace-nowrap">Aksi</th>
              <th className="px-3 py-2 border text-center min-w-[115px] whitespace-nowrap">Tanggal</th>
              <th className="px-3 py-2 border text-center min-w-[120px] whitespace-nowrap">Tgl Realisasi</th>
              <th className="px-2.5 py-2 border text-center min-w-[82px] whitespace-nowrap">Waktu</th>
              <th className="px-3 py-2 border text-center min-w-[145px] whitespace-nowrap">No Kasbon</th>
              <th className="p-2 border text-center min-w-[260px]">Keterangan</th>
              <th className="p-2 border text-center min-w-[115px] whitespace-nowrap">Jumlah Kasbon</th>
              <th className="p-2 border text-center min-w-[115px] whitespace-nowrap">Jumlah Realisasi</th>
              <th className="p-2 border text-center min-w-[110px] whitespace-nowrap">Sisa</th>
              <th className="p-2 border text-center min-w-[120px] whitespace-nowrap">Status</th>
              <th className="p-2 border text-center w-[65px] whitespace-nowrap">User ID</th>
              <th className="p-2 border text-center min-w-[135px] whitespace-nowrap">Updated At</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={13} className="text-center p-4">
                  Memuat...
                </td>
              </tr>
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={13} className="text-center p-4">
                  Tidak ada data.
                </td>
              </tr>
            ) : (
              paginatedData.map((row) => (
                <tr key={row.id} className="border hover:bg-yellow-300 transition-all duration-150 text-center">
                  <td className="px-1.5 py-2 border text-center">
                    <input type="checkbox" checked={selected.includes(row.id)} onChange={() => handleSelect(row.id)} />
                  </td>
                  <td className="px-1 py-1 border text-center align-middle whitespace-nowrap">
                    <div className="inline-flex justify-center items-center gap-[2px]">
                      {row.status === "JADI UANG SAKU" ? (
                        <>
                          {row.no_uang_saku && (
                            <button
                              title={`Cetak Uang Saku (${row.no_uang_saku})`}
                              onClick={() => openPrintSlipUangSaku(row.no_uang_saku!)}
                              className="p-[2px] text-orange-600 hover:text-orange-800"
                            >
                              <FiPrinter size={14} />
                            </button>
                          )}
                          <button
                            title="Batal Konversi Uang Saku (kembalikan ke BELUM REALISASI)"
                            onClick={() => handleCancelKonversiUangSaku(row)}
                            className="p-[2px] text-red-600 hover:text-red-800"
                          >
                            <FiRotateCcw size={14} />
                          </button>
                        </>
                      ) : row.status === "SELESAI" ? (
                        <>
                          <button title="Edit Realisasi" onClick={() => openEditRealisasi(row)} className="p-[2px] text-blue-600 hover:text-blue-800">
                            <FiEdit size={14} />
                          </button>
                          <button title="Batal Realisasi (kembalikan ke BELUM REALISASI)" onClick={() => handleCancelRealisasi(row)} className="p-[2px] text-red-600 hover:text-red-800">
                            <FiRotateCcw size={14} />
                          </button>
                        </>
                      ) : row.status === "DIKEMBALIKAN" ? (
                        <>
                          {row.jenis_kasbon === "UANG_SAKU" && (
                            <button
                              title={`Cetak Slip Kasbon (${row.no_kasbon})`}
                              onClick={() => openPrintSlipKasbon(row.no_kasbon)}
                              className="p-[2px] text-orange-600 hover:text-orange-800"
                            >
                              <FiPrinter size={14} />
                            </button>
                          )}
                          <button
                            title="Batal Pengembalian Dana (kembalikan ke BELUM REALISASI)"
                            onClick={() => handleCancelRealisasi(row)}
                            className="p-[2px] text-red-600 hover:text-red-800"
                          >
                            <FiRotateCcw size={14} />
                          </button>
                        </>
                      ) : row.jenis_kasbon === "UANG_SAKU" ? (
                        <>
                          <button
                            title="Jadikan Uang Saku Driver"
                            onClick={() => openKusModal("convert_us", row)}
                            className="p-[2px] text-indigo-600 hover:text-indigo-800"
                          >
                            <FiArrowRightCircle size={14} />
                          </button>
                          <button
                            title={`Cetak Slip Kasbon (${row.no_kasbon})`}
                            onClick={() => openPrintSlipKasbon(row.no_kasbon)}
                            className="p-[2px] text-orange-600 hover:text-orange-800"
                          >
                            <FiPrinter size={14} />
                          </button>
                          <button title="Edit Kasbon Uang Saku" onClick={() => handleEdit(row)} className="p-[2px] text-blue-600 hover:text-blue-800">
                            <FiEdit size={14} />
                          </button>
                          <button
                            title="Kembalikan Dana (Pengembalian Penuh 100%)"
                            onClick={() => openKembalikanModal(row)}
                            className="p-[2px] text-emerald-600 hover:text-emerald-800"
                          >
                            <FiCornerUpLeft size={14} />
                          </button>
                          <button title="Hapus Kasbon (hanya jika salah input)" onClick={() => handleDeleteSingle(row)} className="p-[2px] text-red-600 hover:text-red-800">
                            <FiTrash2 size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button title="Edit Kasbon" onClick={() => handleEdit(row)} className="p-[2px] text-blue-600 hover:text-blue-800">
                            <FiEdit size={14} />
                          </button>
                          <button
                            title="Kembalikan Dana (Pengembalian Penuh 100%)"
                            onClick={() => openKembalikanModal(row)}
                            className="p-[2px] text-emerald-600 hover:text-emerald-800"
                          >
                            <FiCornerUpLeft size={14} />
                          </button>
                          <button title="Hapus Kasbon (hanya jika salah input)" onClick={() => handleDeleteSingle(row)} className="p-[2px] text-red-600 hover:text-red-800">
                            <FiTrash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-2.5 py-2 border text-center whitespace-nowrap">{formatTanggal(row.tanggal)}</td>
                  <td className="px-2.5 py-2 border text-center whitespace-nowrap">
                    {row.tanggal_realisasi ? formatTanggal(row.tanggal_realisasi) : "-"}
                  </td>
                  <td className="px-2 py-2 border text-center whitespace-nowrap">{row.waktu || "-"}</td>
                  <td className="px-3 py-2 border text-center whitespace-nowrap font-medium">{row.no_kasbon}</td>
                  <td className="p-2 border text-left">{row.keterangan}</td>
                  <td className="px-2.5 py-2 border text-right whitespace-nowrap">{fmtCurrency(row.jumlah_kasbon)}</td>
                  <td className="px-2.5 py-2 border text-right whitespace-nowrap">{fmtCurrency(row.jumlah_realisasi)}</td>
                  <td className="px-2.5 py-2 border text-right whitespace-nowrap">{fmtCurrency(row.sisa ?? row.jumlah_kasbon - row.jumlah_realisasi)}</td>
                  <td className="px-2 py-2 border text-center whitespace-nowrap">
                    {row.status === "JADI UANG SAKU" ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-indigo-100 text-indigo-800">
                          JADI UANG SAKU
                        </span>
                        {row.no_uang_saku && (
                          <span className="text-[11px] font-semibold text-indigo-700">{row.no_uang_saku}</span>
                        )}
                      </div>
                    ) : row.status === "DIKEMBALIKAN" ? (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                        DIKEMBALIKAN
                      </span>
                    ) : row.status === "SELESAI" ? (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                        SELESAI
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                        {row.status}
                      </span>
                    )}
                  </td>
                  <td className="p-2 border text-center">{row.user_id || "-"}</td>
                  <td className="p-2 border text-center whitespace-nowrap">
                    {row.updated_at ? getWIBTimestampFromUTC(row.updated_at) : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-center items-center gap-2 mt-3">
        <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1 border rounded">
          ‹ Prev
        </button>
        <span>
          Halaman {currentPage} dari {totalPages}
        </span>
        <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-3 py-1 border rounded">
          Next ›
        </button>
      </div>

      {/* ---------- Popup Add/Edit Kasbon ---------- */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-start justify-center pt-20 overflow-auto">
          <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-2xl relative">
            <button className="absolute top-3 right-3 text-gray-600" onClick={() => { setShowForm(false); setFormData(defaultForm); }}>
              <FiRotateCcw />
            </button>
            <h3 className="text-xl font-semibold mb-4">{isEdit ? "Edit Kasbon" : "Tambah Kasbon"}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block mb-1 font-semibold">Tanggal</label>
                <input type="date" name="tanggal" value={formData.tanggal || ""} onChange={(e) => setFormData((p) => ({ ...p, tanggal: e.target.value }))} className="w-full border rounded px-3 py-2" />
              </div>
              <div>
                <label className="block mb-1 font-semibold">Waktu</label>
                <input readOnly type="text" value={formData.waktu || new Date().toTimeString().slice(0, 8)} className="w-full border rounded px-3 py-2 bg-gray-100" />
              </div>

              <div>
                <label className="block mb-1 font-semibold">No Kasbon</label>
                <input type="text" name="no_kasbon" value={formData.no_kasbon || ""} onChange={(e) => setFormData((p) => ({ ...p, no_kasbon: e.target.value }))} className="w-full border rounded px-3 py-2" />
                <p className="text-xs text-gray-500 mt-1">Biarkan kosong untuk auto-generate (CA-001-1125)</p>
              </div>

              <div>
                <label className="block mb-1 font-semibold">Keterangan</label>
                <input type="text" value={formData.keterangan || ""} onChange={(e) => setFormData((p) => ({ ...p, keterangan: e.target.value }))} className="w-full border rounded px-3 py-2" />
              </div>

              <div className="col-span-1">
                <label className="block mb-1 font-semibold">Nominal</label>
                <input
                  type="text"
                  value={formatRupiahInput(String(formData.jumlah_kasbon ?? ""))}
                  onChange={(e) => {
                    const num = extractNumber(e.target.value);
                    setFormData((p) => ({ ...p, jumlah_kasbon: num }));
                  }}
                  className="w-full border rounded px-3 py-2 text-right"
                />
              </div>

              <div className="col-span-2 flex justify-end gap-3 mt-3">
                <button onClick={() => { setShowForm(false); setFormData(defaultForm); }} className="bg-red-400 text-white px-4 py-2 rounded">Batal</button>
                <button onClick={handleSaveKasbon} disabled={isSaving} className={`bg-blue-600 text-white px-4 py-2 rounded ${isSaving ? "opacity-50 cursor-not-allowed" : ""}`}>Simpan</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Popup Realisasi ---------- */}
      {showRealisasi && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-start justify-center pt-12 overflow-auto">
          <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-3xl relative">
            <button className="absolute top-3 right-3 text-gray-600" onClick={() => { setShowRealisasi(false); setRealisasiRows([]); setSelectedKasbonForRealisasi(null); }}>
              <FiRotateCcw />
            </button>
            <h3 className="text-xl font-semibold mb-3">Realisasi Kasbon</h3>

            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <label className="block mb-1 font-semibold">Pilih No Kasbon</label>
                <select
                  value={selectedKasbonForRealisasi?.id ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const found = realisasiKasbonList.find((r) => r.id === id) || null;
                    setSelectedKasbonForRealisasi(found ? { ...found } : null);
                  if (found) fetchRealisasi(found.id);
                  else setRealisasiRows([]);
                  }}
                  className="w-full border rounded px-3 py-2"
                >
                  <option value="">-- Pilih Kasbon --</option>
                  {realisasiKasbonList.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.no_kasbon} — {r.keterangan} — {fmtCurrency(r.jumlah_kasbon)} (sisa: {fmtCurrency(r.sisa ?? r.jumlah_kasbon - r.jumlah_realisasi)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1 font-semibold">Tanggal Realisasi</label>
                <input
                  type="date"
                  value={tanggalRealisasi}
                  onChange={(e) => setTanggalRealisasi(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
                <p className="text-xs text-gray-500 mt-1">Tanggal per baris dapat diatur pada masing-masing baris realisasi</p>
              </div>
            </div>

            <div className="mb-2">
              <div className="font-semibold mb-2">Daftar Realisasi</div>

              <div className="grid grid-cols-[3fr_2fr_2.5fr_40px] gap-2 mb-1 text-xs font-semibold text-gray-600">
                <div>Keterangan</div>
                <div>Nominal</div>
                <div>Akun Lawan</div>
                <div />
              </div>
              <div className="space-y-2 max-h-60 overflow-auto">
                {realisasiRows.length === 0 && <div className="text-gray-500">Belum ada baris realisasi.</div>}
                {realisasiRows.map((r, idx) => (
                  <div
                    key={r.id ?? idx} // ✅ tambahkan key unik
                    className="grid grid-cols-[3fr_2fr_2.5fr_40px] gap-2"
                  >
                    <input
                      type="text"
                      value={r.keterangan}
                      onChange={(e) => updateRealisasiRow(idx, { keterangan: e.target.value })}
                      className="border rounded px-2 py-1"
                    />
                    <input
                      type="text"
                      value={formatRupiahInput(String(r.nominal))}
                      onChange={(e) => updateRealisasiRow(idx, { nominal: extractNumber(e.target.value) })}
                      className="border rounded px-2 py-1 text-right"
                    />
                    <SearchableSelect
                      options={coaOptions}
                      value={r.account_id ?? ""}
                      onChange={(v: string) => updateRealisasiRow(idx, { account_id: v })}
                      placeholder="Akun lawan..."
                      className="text-sm"
                    />
                    <button onClick={() => removeRealisasiRow(idx)} className="text-red-600">
                      <FiTrash2 />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  onClick={addRealisasiRow}
                  className="text-white bg-green-600 px-3 py-1 rounded text-sm hover:bg-green-700"
                >
                  + Tambah Baris
                </button>
                {selectedKasbonForRealisasi?.id && selectedKasbonForRealisasi.status !== "SELESAI" && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedKasbonForRealisasi as KasbonRow;
                      const preset = tanggalRealisasi;
                      setShowRealisasi(false);
                      setRealisasiRows([]);
                      setSelectedKasbonForRealisasi(null);
                      openKembalikanModal(target, preset);
                    }}
                    className="flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-300 px-3 py-1 rounded text-sm hover:bg-emerald-100"
                  >
                    <FiCornerUpLeft /> Kembalikan Penuh (Tanpa Belanja)
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 mt-3">
              <div>
                <label className="block mb-1 font-semibold">Total Realisasi</label>
                <input readOnly value={fmtCurrency(totalRealisasi)} className="w-full border rounded px-3 py-2 bg-green-400 font-bold text-center" />
              </div>
              <div>
                <label className="block mb-1 font-semibold">Sisa / Kurang</label>
                <input
                  readOnly
                  value={
                    selectedKasbonForRealisasi
                      ? fmtCurrency((selectedKasbonForRealisasi.jumlah_kasbon || 0) - totalRealisasi)
                      : ""
                  }
                  className="w-full border rounded px-3 py-2 bg-gray-100 text-right"
                />
              </div>
              <div className="flex items-end justify-end gap-3">
                <button onClick={() => { setShowRealisasi(false); setRealisasiRows([]); setSelectedKasbonForRealisasi(null); }} className="bg-red-400 text-white px-4 py-2 rounded">Batal</button>
                <button onClick={handleSaveRealisasi} disabled={isSaving || !selectedKasbonForRealisasi} className={`bg-blue-600 text-white px-4 py-2 rounded ${isSaving ? "opacity-50 cursor-not-allowed" : ""}`}>Simpan</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ---------- Popup Kembalikan Dana Penuh ---------- */}
      {showKembalikan && kasbonToReturn && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-start justify-center pt-20 overflow-auto">
          <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-lg relative">
            <button
              className="absolute top-3 right-3 text-gray-600 hover:text-gray-800"
              onClick={() => {
                setShowKembalikan(false);
                setKasbonToReturn(null);
              }}
            >
              <FiRotateCcw />
            </button>
            <h3 className="text-xl font-semibold mb-1 flex items-center gap-2 text-emerald-700">
              <FiCornerUpLeft /> Kembalikan Dana Kasbon (100%)
            </h3>
            <p className="text-xs text-gray-500 mb-4">
              Gunakan fitur ini bila uang kasbon dikembalikan utuh tanpa realisasi belanja. Saldo Kas Harian pada tanggal kasbon dibuat tetap aman (tidak berubah).
            </p>

            <div className="bg-gray-50 border rounded p-3 mb-4 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-600">No. Kasbon:</span>
                <span className="font-semibold">{kasbonToReturn.no_kasbon}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Tanggal Kasbon Keluar:</span>
                <span className="font-semibold">{formatTanggal(kasbonToReturn.tanggal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Nominal Dikembalikan:</span>
                <span className="font-bold text-emerald-700">{fmtCurrency(kasbonToReturn.jumlah_kasbon)}</span>
              </div>
              {kasbonToReturn.keterangan && (
                <div className="pt-1 border-t text-gray-700">
                  <span className="text-gray-500">Keterangan Awal: </span>
                  {kasbonToReturn.keterangan}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block mb-1 font-semibold text-sm">Tanggal Pengembalian Dana</label>
                <input
                  type="date"
                  min={kasbonToReturn.tanggal || undefined}
                  value={tanggalKembali}
                  onChange={(e) => setTanggalKembali(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Kas Harian pada tanggal ini akan bertambah (Debet) sebesar {fmtCurrency(kasbonToReturn.jumlah_kasbon)}.
                </p>
              </div>

              <div>
                <label className="block mb-1 font-semibold text-sm">Catatan Pengembalian (Opsional)</label>
                <input
                  type="text"
                  placeholder="Contoh: Batal belanja / dikembalikan utuh ke kasir"
                  value={catatanKembali}
                  onChange={(e) => setCatatanKembali(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-5">
              <button
                onClick={() => {
                  setShowKembalikan(false);
                  setKasbonToReturn(null);
                }}
                className="bg-gray-400 hover:bg-gray-500 text-white px-4 py-2 rounded"
              >
                Batal
              </button>
              <button
                onClick={handleSaveKembalikan}
                disabled={isSaving}
                className={`bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded font-semibold ${
                  isSaving ? "opacity-50 cursor-not-allowed" : ""
                }`}
              >
                {isSaving ? "Menyimpan..." : "Simpan Pengembalian"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ---------- Popup Kasbon Uang Saku (KUS-) & Jadikan Uang Saku (US...) ---------- */}
      {kusMode && (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-start pt-16 overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-lg shadow-2xl p-6 relative mb-10">
            <button
              type="button"
              className="absolute top-3 right-3 text-gray-500 hover:text-gray-800"
              onClick={closeKusModal}
            >
              <FiX size={22} />
            </button>

            <h2 className="text-2xl font-semibold mb-2 text-center">
              {kusMode === "convert_us"
                ? "Jadikan Uang Saku Driver"
                : kusMode === "edit_kus"
                ? "Edit Kasbon Uang Saku Driver"
                : "Form Kasbon Uang Saku Driver"}
            </h2>

            {kusMode === "convert_us" && sourceKasbonForUs && (
              <div className="bg-indigo-50 border border-indigo-200 rounded p-3 mb-4 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    Asal Kasbon: <b className="text-indigo-800">{sourceKasbonForUs.no_kasbon}</b> ({formatTanggal(sourceKasbonForUs.tanggal)})
                  </span>
                  <span>
                    Pokok Kasbon: <b className="text-indigo-800">{fmtCurrency(sourceKasbonForUs.jumlah_kasbon)}</b>
                  </span>
                </div>
                <p className="text-xs text-indigo-700 mt-1">
                  No. Surat Jalan terkunci sesuai kasbon ini. Bila jadwal/SJ bergeser, selesaikan konversi ini lalu ganti SJ lewat tombol Edit di menu Uang Saku Driver — keterangan baris Kas Harian akan ikut terupdate sehingga tetap sama untuk tracking audit.
                </p>
              </div>
            )}

            {/* Banner Info Kuning Non-Blocking bila driver masih memegang KUS aktif lain */}
            {activeDriverKusList.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded p-3 mb-4 text-xs space-y-1">
                <div className="font-bold">
                  ℹ️ Info: Driver {kusForm.driver} saat ini sedang memegang {activeDriverKusList.length} Kasbon Uang Saku aktif:
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {activeDriverKusList.map((k) => (
                    <li key={k.id}>
                      <b>{k.no_kasbon}</b> — SJ: <b>{k.no_surat_jalan || "-"}</b> (Berangkat:{" "}
                      {k.tanggal_berangkat ? formatTanggal(k.tanggal_berangkat) : "-"}, Rute: {k.kode_rute || "-"}) —{" "}
                      <b>{fmtCurrency(k.jumlah_kasbon)}</b>
                    </li>
                  ))}
                </ul>
                <div className="text-[11px] text-amber-800 pt-0.5">
                  *Tidak memblokir simpan (tetap bisa disimpan bila memberi bekal 2–3 hari). Namun jika SJ ini adalah pengganti jadwal yang batal/geser, gunakan tombol <b>Jadikan Uang Saku</b> pada kasbon di atas agar tidak keluar uang dobel.
                </div>
              </div>
            )}

            <form onSubmit={handleSubmitKusModal} className="grid grid-cols-2 gap-4 pb-2">
              {/* Nomor Dokumen */}
              <div className="col-span-2">
                <label className="block mb-1 font-semibold">
                  {kusMode === "convert_us" ? "No Uang Saku Driver (Baru)" : "No Kasbon Uang Saku"}
                </label>
                <input
                  type="text"
                  value={kusForm.no_dokumen}
                  readOnly
                  className="w-full border rounded px-3 py-2 bg-gray-100 cursor-not-allowed font-semibold"
                />
              </div>

              {/* Tanggal */}
              <div>
                <label className="block mb-1 font-semibold">
                  {kusMode === "convert_us" ? "Tanggal Uang Saku" : "Tanggal Kasbon"}
                </label>
                <input
                  type="date"
                  min={kusMode === "convert_us" ? sourceKasbonForUs?.tanggal || undefined : undefined}
                  value={kusForm.tanggal}
                  onChange={(e) => setKusForm((prev) => ({ ...prev, tanggal: e.target.value }))}
                  className="w-full border rounded px-3 py-2"
                />
              </div>

              {/* No Surat Jalan (autocomplete persis UangSakuDriver) */}
              <div className="relative">
                <label className="block mb-1 font-semibold">No Surat Jalan</label>
                <input
                  type="text"
                  value={sjSearch}
                  readOnly={kusMode === "convert_us"}
                  onChange={(e) => {
                    if (kusMode === "convert_us") return;
                    const val = e.target.value;
                    setSjSearch(val);
                    setShowSjDropdown(true);
                    setSjHighlightIdx(-1);
                    setKusForm((prev) => ({ ...prev, no_surat_jalan: val }));
                  }}
                  onFocus={() => {
                    if (kusMode !== "convert_us") setShowSjDropdown(true);
                  }}
                  onBlur={() => setTimeout(() => setShowSjDropdown(false), 150)}
                  onKeyDown={(e) => {
                    if (kusMode === "convert_us") return;
                    const matched = sjList.filter((sj) =>
                      sj.no_surat_jalan?.toLowerCase().includes(sjSearch.toLowerCase())
                    );
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSjHighlightIdx((prev) => (prev < matched.length - 1 ? prev + 1 : 0));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSjHighlightIdx((prev) => (prev > 0 ? prev - 1 : matched.length - 1));
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (sjHighlightIdx >= 0 && sjHighlightIdx < matched.length) {
                        handleSelectSjInKus(matched[sjHighlightIdx]);
                      }
                    } else if (e.key === "Escape") {
                      setShowSjDropdown(false);
                    }
                  }}
                  placeholder="Cari No Surat Jalan aktif..."
                  className={`w-full border rounded px-3 py-2 ${
                    kusMode === "convert_us" ? "bg-gray-100 cursor-not-allowed font-semibold" : ""
                  }`}
                  autoComplete="off"
                />
                {kusMode === "convert_us" && (
                  <p className="text-xs text-gray-500 mt-1">
                    Terkunci sesuai kasbon. Ganti SJ lewat tombol Edit agar keterangan Kas Harian ikut sama.
                  </p>
                )}

                {showSjDropdown && kusMode !== "convert_us" && (
                  <ul className="absolute z-50 w-full max-h-60 overflow-auto bg-white border rounded mt-1 shadow-lg text-sm">
                    {sjList
                      .filter((sj) =>
                        sj.no_surat_jalan?.toLowerCase().includes(sjSearch.toLowerCase())
                      )
                      .map((sj, idx) => (
                        <li
                          key={sj.id ?? `${sj.no_surat_jalan}-${idx}`}
                          onMouseDown={(ev) => {
                            ev.preventDefault();
                            handleSelectSjInKus(sj);
                          }}
                          className={`px-3 py-2 cursor-pointer ${
                            sjHighlightIdx === idx ? "bg-blue-100" : "hover:bg-gray-200"
                          }`}
                        >
                          <div className="font-semibold">{sj.no_surat_jalan}</div>
                          <div className="text-xs text-gray-500">
                            {sj.driver} • {sj.no_polisi} • {sj.kode_rute}
                          </div>
                        </li>
                      ))}
                    {sjList.filter((sj) =>
                      sj.no_surat_jalan?.toLowerCase().includes(sjSearch.toLowerCase())
                    ).length === 0 && (
                      <li className="px-3 py-2 text-gray-400">Tidak ditemukan SJ aktif</li>
                    )}
                  </ul>
                )}
              </div>

              {/* Tanggal Berangkat & Kembali */}
              <div>
                <label className="block mb-1 font-semibold">Tanggal Berangkat & Kembali</label>
                <input
                  type="text"
                  readOnly
                  value={
                    kusForm.tanggal_berangkat && kusForm.tanggal_kembali
                      ? `${formatTanggal(kusForm.tanggal_berangkat)} s/d ${formatTanggal(kusForm.tanggal_kembali)}`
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
                  value={kusForm.crew ? `${kusForm.driver} / ${kusForm.crew}` : kusForm.driver}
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
                  value={kusForm.no_polisi}
                  className="w-full border rounded px-3 py-2 bg-gray-100"
                />
              </div>

              {/* Kode Unit */}
              <div>
                <label className="block mb-1 font-semibold">Kode Unit</label>
                <input
                  type="text"
                  readOnly
                  value={kusForm.kode_unit}
                  className="w-full border rounded px-3 py-2 bg-gray-100"
                />
              </div>

              {/* Kode Rute */}
              <div className="col-span-2 sm:col-span-1">
                <label className="block mb-1 font-semibold">Kode Rute</label>
                <input
                  type="text"
                  readOnly
                  value={kusForm.kode_rute}
                  className="w-full border rounded px-3 py-2 bg-gray-100"
                />
              </div>

              {/* BBM */}
              <div>
                <label className="block mb-1 font-semibold">BBM</label>
                <input
                  type="text"
                  value={"Rp " + (kusForm.bbm ? kusForm.bbm.toLocaleString("id-ID") : "0")}
                  onChange={(e) =>
                    setKusForm((prev) => ({ ...prev, bbm: extractNumber(e.target.value) }))
                  }
                  className="w-full border rounded px-3 py-2 text-left"
                />
              </div>

              {/* Uang Makan */}
              <div>
                <label className="block mb-1 font-semibold">Uang Makan</label>
                <input
                  type="text"
                  value={"Rp " + (kusForm.uang_makan ? kusForm.uang_makan.toLocaleString("id-ID") : "0")}
                  onChange={(e) =>
                    setKusForm((prev) => ({ ...prev, uang_makan: extractNumber(e.target.value) }))
                  }
                  className="w-full border rounded px-3 py-2 text-left"
                />
              </div>

              {/* Parkir */}
              <div>
                <label className="block mb-1 font-semibold">Parkir</label>
                <input
                  type="text"
                  value={"Rp " + (kusForm.parkir ? kusForm.parkir.toLocaleString("id-ID") : "0")}
                  onChange={(e) =>
                    setKusForm((prev) => ({ ...prev, parkir: extractNumber(e.target.value) }))
                  }
                  className="w-full border rounded px-3 py-2 text-left"
                />
              </div>

              {/* Jumlah */}
              <div className="col-span-2 my-1 font-bold text-center">
                <label className="block mb-1 font-semibold">Jumlah</label>
                <input
                  type="text"
                  readOnly
                  value={"Rp " + (kusForm.jumlah ? kusForm.jumlah.toLocaleString("id-ID") : "0")}
                  className="w-full border rounded px-3 py-2 bg-green-400 text-center font-bold text-xl"
                />
                {kusMode === "convert_us" && sourceKasbonForUs && (
                  <div className="text-xs font-normal mt-1 text-gray-700">
                    {sourceKasbonForUs.jumlah_kasbon === kusForm.jumlah ? (
                      <span className="text-emerald-700 font-semibold">
                        Pas dengan Pokok Kasbon (Net perubahan Kas Harian hari ini: Rp 0)
                      </span>
                    ) : sourceKasbonForUs.jumlah_kasbon > kusForm.jumlah ? (
                      <span className="text-blue-700 font-semibold">
                        Sisa kembali ke kasir: {fmtCurrency(sourceKasbonForUs.jumlah_kasbon - kusForm.jumlah)} (otomatis masuk Debet Sisa Kasbon)
                      </span>
                    ) : (
                      <span className="text-red-700 font-semibold">
                        Tambahan kas keluar: {fmtCurrency(kusForm.jumlah - sourceKasbonForUs.jumlah_kasbon)} (uang saku melebihi kasbon awal)
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Kartu Etoll */}
              <div className="col-span-2">
                <label className="block mb-1 font-semibold">Kartu Etoll</label>
                <input
                  type="text"
                  value={kusForm.kartu_etoll}
                  onChange={(e) => setKusForm((prev) => ({ ...prev, kartu_etoll: e.target.value }))}
                  className="w-full border rounded px-3 py-2"
                />
              </div>

              {/* Tombol Aksi */}
              <div className="col-span-2 flex justify-end gap-3 mt-3">
                <button
                  type="button"
                  onClick={closeKusModal}
                  className="bg-red-400 text-white px-4 py-2 rounded hover:bg-red-500"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className={`bg-blue-600 text-white px-5 py-2 rounded hover:bg-blue-700 font-semibold ${
                    isSaving ? "opacity-50 cursor-not-allowed" : ""
                  }`}
                >
                  {isSaving
                    ? "Menyimpan..."
                    : kusMode === "convert_us"
                    ? "Simpan & Jadikan Uang Saku"
                    : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
