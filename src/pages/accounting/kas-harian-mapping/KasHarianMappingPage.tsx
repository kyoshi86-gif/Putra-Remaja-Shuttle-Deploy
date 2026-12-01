import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabaseClient";
import SearchableSelect from "@/components/common/SearchableSelect";
import { Trash2 } from "lucide-react";

type Jenis = "debet" | "kredit";

interface SumberRow {
  id: string;
  sumber_tabel: string | null;
  kategori: string;
  jenis_transaksi: Jenis;
  account_id: string;
  is_standard?: boolean | null;
  accounts?: Array<{
    code: string;
    name: string;
  }> | null;
}

interface CoaOption {
  id: string;
  code: string;
  name: string;
}

// Pemetaan entity (cabang/outlet) -> akun kas default.
// Disimpan di tabel `kas_default_akun_entity`. Entitas diambil dari tabel
// `entities` supaya outlet yang belum punya baris tetap bisa diatur di sini.
interface EntityOption {
  id: string;
  kode: string;
  nama: string;
}

interface EntityKasRow {
  entity_id: string;
  account_id: string;
}

const SUMBER_LABEL: Record<string, string> = {
  uang_saku_driver: "Uang Saku Driver",
  premi_driver: "Premi Driver",
  perpal: "Perpal",
  potongan: "Potongan Driver",
  realisasi_saku_header: "Realisasi Saku (Header)",
  realisasi_saku_item: "Realisasi Saku (Detail)",
  realisasi_saku_sisa: "Sisa / Kembali",
};

// Baris mapping BAWAAN (standar / seed) ditandai dengan kolom is_standard
// di database. Baris ini dilindungi dari tombol Hapus — hanya mapping yang
// ditambahkan via "Tambah Mapping Baru" (is_standard = false) yang
// menampilkan tombol Hapus.

// Baris yang disembunyikan dari halaman mapping karena ditangani langsung di
// form KasHarian: Kas Masuk / Kas Keluar (tanpa sumber, manual multi-baris)
// dan Sisa / Kembali (jurnal dibentuk otomatis saat realisasi).
const HIDDEN_MAPPING_KEYS = new Set<string>([
  "|Kas Masuk|debet",
  "|Kas Keluar|kredit",
  "realisasi_saku_sisa|SISA|debet",
]);

function isSeedRow(r: { is_standard?: boolean | null }) {
  return r.is_standard === true;
}

function isHiddenRow(r: { sumber_tabel: string | null; kategori: string; jenis_transaksi: string }) {
  return HIDDEN_MAPPING_KEYS.has(`${r.sumber_tabel ?? ""}|${r.kategori}|${r.jenis_transaksi}`);
}

const KATEGORI_LABEL: Record<string, string> = {
  UANG_SAKU: "Uang Saku Driver",
  PREMI: "Premi Driver",
  BONUS: "Bonus Driver",
  PERPAL: "Perpal",
  "Jaminan Driver": "Potongan Jaminan Driver",
  "Piutang Driver": "Potongan Piutang Driver",
  "Piutang Hp": "Potongan Piutang HP",
  "Klaim Laka": "Potongan Klaim Laka",
  "Klaim BBM": "Potongan Klaim BBM",
  "Klaim Etoll": "Potongan Klaim Etoll",
  Bayar: "Potongan Bayar / Angsuran",
  REALISASI_SAKU: "Realisasi Saku (Header)",
  SISA: "Sisa / Kembali Uang Saku",
  BBM: "Realisasi Biaya BBM",
  MAKAN: "Realisasi Biaya Makan",
  PARKIR: "Realisasi Biaya Parkir",
  ETOLL: "Realisasi Biaya E-toll",
};

function tampilLabel(sumber: string | null, kategori: string): string {
  if (sumber === "potongan") {
    return KATEGORI_LABEL[kategori] ?? kategori;
  }
  if (sumber === "realisasi_saku_item") {
    return KATEGORI_LABEL[kategori] ?? `Realisasi ${kategori}`;
  }
  return KATEGORI_LABEL[kategori] ?? SUMBER_LABEL[sumber ?? ""] ?? kategori;
}

function PanduanCard() {
  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-5 text-sm text-slate-700">
      <div className="font-semibold text-blue-900 mb-2">📘 Dari mana transaksi ini berasal?</div>
      <p className="mb-2">
        Setiap transaksi kas harian dibuat otomatis oleh form di atasnya. Mapping di
        bawah ini menghubungkan setiap jenis transaksi ke akun COA yang sesuai.{" "}
        <b>Sisi debet/kredit sudah otomatis</b> mengikuti jenis transaksinya — Anda cukup
        memilih akun lawannya.
      </p>
      <ul className="space-y-1.5 list-disc pl-5">
        <li><b>Uang Saku Driver</b> → uang muka yang diberikan ke sopir (kredit, keluar dari kas).</li>
        <li><b>Premi / Bonus / Perpal</b> → biaya tenaga kerja / perjalanan sopir.</li>
        <li><b>Potongan Driver</b> (jaminan, piutang, klaim) → dipotong dari premi, kewajiban ke sopir.</li>
        <li><b>Realisasi Saku</b> → pemakaian uang saku: header (uang muka) + detail biaya (BBM, makan, parkir, e-toll).</li>
        <li><b>Sisa / Kembali</b> → kembalian uang saku dari sopir ke kas.</li>
      </ul>
    </div>
  );
}

export default function KasHarianMappingPage() {
  const [rows, setRows] = useState<SumberRow[]>([]);
  const [coa, setCoa] = useState<CoaOption[]>([]);
  const [kasDefault, setKasDefault] = useState<string>("");
  const [entities, setEntities] = useState<EntityOption[]>([]);
  const [entityKas, setEntityKas] = useState<EntityKasRow[]>([]);
  const [entityDraft, setEntityDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Perubahan yang belum disimpan (staging)
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [kasDefaultDraft, setKasDefaultDraft] = useState<string | null>(null);

  // ---- form tambah baru ----
  const [newSumber, setNewSumber] = useState<string>("potongan");
  const [newKategori, setNewKategori] = useState("");
  const [newJenis, setNewJenis] = useState<Jenis>("debet");
  const [newAcc, setNewAcc] = useState("");

  const loadCoa = useCallback(async () => {
    const { data } = await supabase
      .from("accounts")
      .select("id, code, name")
      .eq("is_active", true)
      .eq("is_posting", true)
      .order("code");
    setCoa(data ?? []);
  }, []);

  const loadRows = useCallback(async () => {
    const { data } = await supabase
      .from("kas_harian_akun_mapping")
      .select("id, sumber_tabel, kategori, jenis_transaksi, account_id, is_standard, accounts(code, name)")
      .order("jenis_transaksi")
      .order("kategori");
    setRows((data ?? []) as SumberRow[]);
  }, []);

  const loadKasDefault = useCallback(async () => {
    const { data } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "KAS_DEFAULT_ACCOUNT_ID")
      .single();
    if (data?.value) setKasDefault(String(data.value));
  }, []);

  // Daftar entity (cabang/outlet) + akun kas default per entity.
  const loadEntities = useCallback(async () => {
    const [{ data: ent }, { data: kas }] = await Promise.all([
      supabase.from("entities").select("id, kode, nama").order("kode"),
      supabase.from("kas_default_akun_entity").select("entity_id, account_id"),
    ]);
    setEntities((ent ?? []) as EntityOption[]);
    setEntityKas((kas ?? []) as EntityKasRow[]);
  }, []);

  useEffect(() => {
    (async () => {
      await Promise.all([loadCoa(), loadRows(), loadKasDefault(), loadEntities()]);
      setLoading(false);
    })();
  }, [loadCoa, loadRows, loadKasDefault, loadEntities]);

  const sourceOptions = useMemo(() => Object.entries(SUMBER_LABEL), []);

  const coaOptions = useMemo(
    () =>
      coa.map((c) => ({
        value: c.id,
        label: `${c.code} ${c.name}`,
        searchText: `${c.code} ${c.name}`,
      })),
    [coa]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SumberRow[]>();
    for (const r of rows) {
      if (isHiddenRow(r)) continue;
      const key = r.sumber_tabel ?? "(tanpa sumber)";
      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([src, list]) => ({
      src,
      label: SUMBER_LABEL[src] ?? src,
      list,
    }));
  }, [rows]);

  const entityAccount = (entityId: string) => {
    const draftVal = entityDraft[entityId];
    if (draftVal !== undefined) return draftVal;
    return entityKas.find((x) => x.entity_id === entityId)?.account_id ?? "";
  };

  const isEntityDirty = (entityId: string) => {
    const draftVal = entityDraft[entityId];
    if (draftVal === undefined) return false;
    const saved = entityKas.find((x) => x.entity_id === entityId)?.account_id ?? "";
    return draftVal !== saved;
  };

  // banyaknya mapping berubah yang belum disimpan
  const pendingCount = useMemo(() => {
    let n = 0;
    for (const r of rows) {
      if (draft[r.id] !== undefined && draft[r.id] !== r.account_id) n += 1;
    }
    if (kasDefaultDraft !== null && kasDefaultDraft !== kasDefault) n += 1;
    for (const ent of entities) {
      const v = entityDraft[ent.id];
      if (v === undefined) continue;
      const saved = entityKas.find((x) => x.entity_id === ent.id)?.account_id ?? "";
      if (v !== saved) n += 1;
    }
    return n;
  }, [rows, draft, kasDefaultDraft, kasDefault, entities, entityDraft, entityKas]);

  const accountDraft = (r: SumberRow) => {
    const v = draft[r.id];
    return v !== undefined ? v : r.account_id;
  };

  const isRowDirty = (r: SumberRow) =>
    draft[r.id] !== undefined && draft[r.id] !== r.account_id;

  const setDraftAccount = (id: string, value: string) => {
    setDraft((prev) => {
      const next = { ...prev };
      if (value === "") {
        delete next[id];
      } else {
        next[id] = value;
      }
      return next;
    });
  };

  const batalPerubahan = () => {
    setDraft({});
    setKasDefaultDraft(null);
    setEntityDraft({});
    setMsg(null);
  };

  const simpanSemua = async () => {
    const changes: string[] = [];
    for (const r of rows) {
      const v = draft[r.id];
      if (v !== undefined && v !== r.account_id) {
        changes.push(`${tampilLabel(r.sumber_tabel, r.kategori)} → ${coa.find((c) => c.id === v)?.code ?? ""} ${coa.find((c) => c.id === v)?.name ?? ""}`);
      }
    }
    if (kasDefaultDraft !== null && kasDefaultDraft !== kasDefault) {
      changes.push(`Akun Kas default → ${coa.find((c) => c.id === kasDefaultDraft)?.code ?? ""} ${coa.find((c) => c.id === kasDefaultDraft)?.name ?? ""}`);
    }
    for (const ent of entities) {
      const v = entityDraft[ent.id];
      if (v === undefined) continue;
      const saved = entityKas.find((x) => x.entity_id === ent.id)?.account_id ?? "";
      if (v !== saved) {
        changes.push(`Kas ${ent.kode} → ${v === "" ? "(kosong)" : `${coa.find((c) => c.id === v)?.code ?? ""} ${coa.find((c) => c.id === v)?.name ?? ""}`}`);
      }
    }

    if (changes.length === 0) return;

    const ok = window.confirm(
      `Terapkan ${changes.length} perubahan berikut?\n\n` + changes.map((c) => `• ${c}`).join("\n")
    );
    if (!ok) return;

    setSaving(true);
    const errs: string[] = [];

    // update baris mapping yang berubah
    for (const r of rows) {
      const v = draft[r.id];
      if (v === undefined || v === r.account_id) continue;
      const { error } = await supabase
        .from("kas_harian_akun_mapping")
        .update({ account_id: v })
        .eq("id", r.id);
      if (error) errs.push(`${tampilLabel(r.sumber_tabel, r.kategori)}: ${error.message}`);
    }

    // update akun kas default
    if (kasDefaultDraft !== null && kasDefaultDraft !== kasDefault) {
      const { error } = await supabase
        .from("app_settings")
        .upsert({ key: "KAS_DEFAULT_ACCOUNT_ID", value: kasDefaultDraft }, { onConflict: "key" });
      if (error) errs.push(`Akun Kas default: ${error.message}`);
    }

    // update akun kas default PER ENTITY (petty cash outlet)
    for (const ent of entities) {
      const v = entityDraft[ent.id];
      if (v === undefined) continue;
      const saved = entityKas.find((x) => x.entity_id === ent.id)?.account_id ?? "";
      if (v === saved) continue;

      if (v === "") {
        // dikosongkan -> hapus baris (jatuh ke default global)
        const { error } = await supabase
          .from("kas_default_akun_entity")
          .delete()
          .eq("entity_id", ent.id);
        if (error) errs.push(`Kas ${ent.kode}: ${error.message}`);
      } else {
        const { error } = await supabase
          .from("kas_default_akun_entity")
          .upsert(
            { entity_id: ent.id, account_id: v, updated_at: new Date().toISOString() },
            { onConflict: "entity_id" }
          );
        if (error) errs.push(`Kas ${ent.kode}: ${error.message}`);
      }
    }

    setSaving(false);

    if (errs.length > 0) {
      setMsg({ kind: "err", text: "Sebagian gagal disimpan: " + errs.join(" | ") });
      return;
    }

    // refresh state agar sinkron dengan DB
    await Promise.all([loadRows(), loadKasDefault(), loadEntities()]);
    setDraft({});
    setKasDefaultDraft(null);
    setEntityDraft({});
    setMsg({ kind: "ok", text: `✅ ${changes.length} perubahan berhasil disimpan.` });
  };

  const tambahRow = async (e: FormEvent) => {
    e.preventDefault();
    if (!newKategori.trim() || !newAcc) {
      setMsg({ kind: "err", text: "Lengkapi jenis transaksi dan akun." });
      return;
    }
    if (!window.confirm(`Tambah mapping baru? ${newSumber} / ${newKategori.trim()} → ${coa.find((c) => c.id === newAcc)?.code ?? ""} ${coa.find((c) => c.id === newAcc)?.name ?? ""}`)) {
      return;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from("kas_harian_akun_mapping")
      .insert({
        sumber_tabel: newSumber,
        kategori: newKategori.trim(),
        jenis_transaksi: newJenis,
        account_id: newAcc,
      })
      .select("id, sumber_tabel, kategori, jenis_transaksi, account_id, is_standard, accounts(code, name)")
      .single();
    setSaving(false);
    if (error || !data) {
      setMsg({ kind: "err", text: "Gagal menambah: " + (error?.message ?? "data kosong") });
      return;
    }
    setRows((prev) => [...prev, data as SumberRow]);
    setNewSumber("potongan");
    setNewKategori("");
    setNewJenis("debet");
    setNewAcc("");
    setMsg({ kind: "ok", text: "Mapping ditambahkan." });
  };

  const hapusRow = async (r: SumberRow) => {
    if (!window.confirm(`Hapus mapping "${tampilLabel(r.sumber_tabel, r.kategori)}"?`)) return;
    const { error } = await supabase
      .from("kas_harian_akun_mapping")
      .delete()
      .eq("id", r.id);
    if (error) {
      setMsg({ kind: "err", text: "Gagal menghapus: " + error.message });
      return;
    }
    setRows((prev) => prev.filter((x) => x.id !== r.id));
    setMsg({ kind: "ok", text: "Mapping dihapus." });
  };

  if (loading) {
    return <div className="p-6 text-slate-500">Memuat…</div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-5 w-full">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Mapping Akun Kas Harian</h1>
        <p className="text-sm text-slate-500 mt-1">
          Hubungkan setiap jenis transaksi (dari Uang Saku, Premi, Realisasi) ke akun COA.
        </p>
      </div>

      <PanduanCard />

      {/* Bilah perubahan belum disimpan */}
      {pendingCount > 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex-1 text-sm text-amber-900">
            <span className="font-semibold">⚠️ {pendingCount} perubahan belum disimpan.</span>{" "}
            Periksa kembali sebelum menerapkan.
          </div>
          <div className="flex gap-2">
            <button
              onClick={batalPerubahan}
              disabled={saving}
              className="h-[40px] px-4 rounded-lg border border-amber-300 text-amber-800 text-sm font-medium hover:bg-amber-100 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              onClick={simpanSemua}
              disabled={saving}
              className="h-[40px] px-4 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {saving ? "Menyimpan…" : "Simpan Perubahan"}
            </button>
          </div>
        </div>
      ) : null}

      {msg && (
        <div
          className={`text-sm px-4 py-3 rounded-xl border ${
            msg.kind === "ok"
              ? "bg-green-50 border-green-200 text-green-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Akun Kas default */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="font-semibold text-slate-800 mb-1">🏦 Akun Kas Default</div>
        <p className="text-xs text-slate-500 mb-4">
          Akun ini dipakai untuk sisi kas dari semua transaksi (biasanya <b>111001 Kas Shuttle</b>).
        </p>
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <div className="w-full sm:w-96">
            <SearchableSelect
              value={kasDefaultDraft ?? kasDefault}
              options={coaOptions}
              clearLabel="— Pilih akun Kas —"
              onChange={setKasDefaultDraft}
            />
          </div>
          {kasDefaultDraft !== null && kasDefaultDraft !== kasDefault && (
            <span className="text-xs font-medium text-amber-700">● belum disimpan</span>
          )}
        </div>
      </div>

      {/* Akun Kas per Entity (petty cash tiap cabang/outlet) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="font-semibold text-slate-800 mb-1">🏬 Akun Kas per Cabang / Outlet</div>
        <p className="text-xs text-slate-500 mb-4">
          Setiap cabang punya kas sendiri. Transaksi kas dari outlet akan masuk ke akun di bawah ini,
          bukan lagi menumpuk ke <b>111001 Kas Shuttle</b>. Kolom kosong = pakai Akun Kas Default.
        </p>
        <div className="flex flex-col gap-3">
          {entities.length === 0 && (
            <div className="text-sm text-slate-400">Belum ada data cabang.</div>
          )}
          {entities.map((ent) => {
            const dirty = isEntityDirty(ent.id);
            return (
              <div
                key={ent.id}
                className={`flex flex-col sm:flex-row gap-3 items-start sm:items-center rounded-xl border px-4 py-3 ${
                  dirty ? "border-amber-300 bg-amber-50/60" : "border-slate-200"
                }`}
              >
                <div className="w-full sm:w-56 shrink-0">
                  <div className="text-sm font-semibold text-slate-800">
                    {ent.kode}
                    <span className="ml-2 font-normal text-slate-500">{ent.nama}</span>
                  </div>
                  {dirty && (
                    <div className="text-xs text-amber-700 mt-0.5">● belum disimpan</div>
                  )}
                </div>
                <div className="w-full sm:w-96">
                  <SearchableSelect
                    value={entityAccount(ent.id)}
                    options={coaOptions}
                    clearLabel="— Pakai Akun Kas Default —"
                    onChange={(v) =>
                      setEntityDraft((prev) => ({ ...prev, [ent.id]: v }))
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daftar mapping per sumber */}
      {grouped.map((grp) => (
        <div key={grp.src}>
          <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide mb-3">
            {grp.label}
          </h2>
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs text-slate-500">
                  <th className="px-5 py-3 font-medium text-center w-[34%]">Jenis Transaksi</th>
                  <th className="px-4 py-3 font-medium text-center w-[14%]">Sisi</th>
                  <th className="px-4 py-3 font-medium text-center w-[40%]">Akun COA Lawan</th>
                  <th className="px-4 py-3 font-medium text-center w-[12%]">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {grp.list.map((r) => {
                  const dirty = isRowDirty(r);
                  return (
                    <tr
                      key={r.id}
                      className={`border-t border-slate-100 ${dirty ? "bg-amber-50/60" : ""}`}
                    >
                      <td className="px-5 py-3 text-center">
                        <div className="text-slate-800">{tampilLabel(r.sumber_tabel, r.kategori)}</div>
                        {dirty && (
                          <div className="text-xs text-amber-700 mt-0.5">● belum disimpan</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                            r.jenis_transaksi === "debet"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {r.jenis_transaksi === "debet" ? "Debet" : "Kredit"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="w-full sm:w-80 mx-auto">
                          <SearchableSelect
                            value={accountDraft(r)}
                            options={coaOptions}
                            clearLabel="— Pilih —"
                            onChange={(v) => setDraftAccount(r.id, v)}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {!isSeedRow(r) ? (
                          <button
                            onClick={() => hapusRow(r)}
                            title="Hapus mapping"
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 text-xs font-semibold text-red-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {grp.list.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-4 text-slate-400">
                      Belum ada mapping.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Tambah mapping baru */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="font-semibold text-slate-800 mb-4">➕ Tambah Mapping Baru</div>
        <form onSubmit={tambahRow} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Sumber Transaksi</label>
            <select
              className="w-full h-[44px] border border-slate-300 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
              value={newSumber}
              onChange={(e) => setNewSumber(e.target.value)}
            >
              {sourceOptions.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
              <option value="kasbon">Kasbon Driver</option>
              <option value="">(Tanpa sumber)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Nama Jenis / Kata Kunci</label>
            <input
              className="w-full h-[44px] border border-slate-300 rounded-lg px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
              value={newKategori}
              onChange={(e) => setNewKategori(e.target.value)}
              placeholder="cth: Klaim Laka, Parkir, Premi"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Sisi Transaksi</label>
            <select
              className="w-full h-[44px] border border-slate-300 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
              value={newJenis}
              onChange={(e) => setNewJenis(e.target.value as Jenis)}
            >
              <option value="debet">Debet (masuk kas / potongan)</option>
              <option value="kredit">Kredit (keluar kas / biaya)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Akun COA Lawan</label>
            <SearchableSelect
              value={newAcc}
              options={coaOptions}
              clearLabel="— Pilih akun —"
              onChange={setNewAcc}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="h-[44px] px-5 bg-slate-800 text-white font-medium rounded-lg text-sm hover:bg-slate-900 disabled:opacity-50"
            >
              {saving ? "Menyimpan…" : "Tambah Mapping"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
