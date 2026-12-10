import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";

export default function CetakUangSaku() {
  const [searchParams] = useSearchParams();
  const autoPrint = searchParams.get("autoPrint") === "true";
  const isKasbonMode = searchParams.get("jenis") === "kasbon";

  interface UangSakuRow {
    id: number;
    no_uang_saku: string;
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
    user_id: string;
    keterangan: string;
    tanggal: string;
    waktu: string;
  }

  const [data, setData] = useState<UangSakuRow | null>(null);

  interface CustomUser {
    id: string;
    name?: string;
    email?: string;
  }

  const [customUser, setCustomUser] = useState<CustomUser | null>(null);

  // === AMBIL USER LOGIN DARI LOCALSTORAGE ===
  useEffect(() => {
    const storedUser = localStorage.getItem("custom_user");
    if (storedUser) {
      try {
        setCustomUser(JSON.parse(storedUser));
      } catch (err) {
        console.error("Gagal parsing user:", err);
      }
    }
  }, []);

  // === FETCH DATA DARI SUPABASE ===
  const normalizeNomor = (v: string | null) => {
    if (!v) return "";
    return v.trim().replace(/^US-/, "US").toUpperCase(); // hilangkan strip setelah US
  }

  useEffect(() => {
    const fetchData = async () => {
      const raw = searchParams.get("no");
      if (!raw) return;

      if (isKasbonMode) {
        const noKasbon = raw.trim().toUpperCase();
        const { data: kb, error: kbErr } = await supabase
          .from("kasbon")
          .select("*")
          .eq("no_kasbon", noKasbon)
          .maybeSingle();

        if (kbErr) {
          console.error("❌ Gagal ambil data kasbon:", kbErr.message);
          return;
        }
        if (!kb) {
          console.warn("❌ Tidak ditemukan data kasbon:", noKasbon);
          setData(null);
          return;
        }

        setData({
          id: kb.id,
          no_uang_saku: kb.no_kasbon,
          no_surat_jalan: kb.no_surat_jalan || "",
          tanggal_berangkat: kb.tanggal_berangkat || "",
          tanggal_kembali: kb.tanggal_kembali || "",
          driver: kb.driver || "",
          crew: kb.crew || "",
          no_polisi: kb.no_polisi || "",
          kode_unit: kb.kode_unit || "",
          kode_rute: kb.kode_rute || "",
          bbm: Number(kb.bbm ?? 0),
          uang_makan: Number(kb.uang_makan ?? 0),
          parkir: Number(kb.parkir ?? 0),
          jumlah: Number(kb.jumlah_kasbon ?? 0),
          kartu_etoll: kb.kartu_etoll || "",
          user_id: kb.user_id || "",
          keterangan: kb.keterangan || "",
          tanggal: kb.tanggal || "",
          waktu: kb.waktu || "",
        });
        return;
      }

      const noUangSaku = normalizeNomor(raw);
      if (!noUangSaku) return;

      const { data, error } = await supabase
        .from("uang_saku_driver")
        .select("*")
        .eq("no_uang_saku", noUangSaku)
        .maybeSingle();

      if (error) {
        console.error("❌ Gagal ambil data:", error.message);
        return;
      }

      if (!data) {
        console.warn("❌ Tidak ditemukan data uang saku:", noUangSaku);
        setData(null);
        return;
      }

      setData(data);
    };

    fetchData();
  }, [searchParams, isKasbonMode]);

  // === AUTOPRINT ===
  useEffect(() => {
    if (!data || !autoPrint) return;

    let printed = false;

    const handleBeforePrint = () => {
      printed = true;
    };

    const handleAfterPrint = () => {
      setTimeout(() => {
        if (printed) window.close();
      }, 300);
    };

    window.addEventListener("beforeprint", handleBeforePrint);
    window.addEventListener("afterprint", handleAfterPrint);

    const timer = setTimeout(() => {
      window.print();
    }, 800);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeprint", handleBeforePrint);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [data, autoPrint]);

  // === FORMAT ===
  const formatRupiah = (value: number | string | null) => {
  if (!value || isNaN(Number(value))) return "";
  return Number(value).toLocaleString("id-ID");
  };

  if (!data) return <p className="text-center mt-10">Memuat data...</p>;

  return (
    <div className="a5-sheet print-sheet print-container font-sans p-4 bg-white text-[12px]">
      {/* HEADER */}
      <div className="flex justify-between items-start border-b border-black mb-1">
        <div>
          <img src="/logo.png" alt="Logo" className="h-12" />
          <p className="font-semibold mt-1 text-[11px]">
            Hotline : 081 1250 8818
          </p>
        </div>
        <div className="text-right text-[11px]">
          <p>Jl. Ringroad Barat No. 15 Demakijo</p>
          <p>Yogyakarta 55292</p>
          <p>Email : shuttle@putraremaja.co.id</p>
        </div>
      </div>

      {/* JUDUL */}
      <h2 className="text-center font-bold underline mb-1 text-[16px]">
        {isKasbonMode ? "KASBON" : "UANG SAKU DRIVER"}
      </h2>
      <p className="text-center font-semibold mb-2">
        NO. &nbsp;&nbsp;{data.no_uang_saku}
      </p>

      {/* INFO UTAMA */}
      <div className="grid grid-cols-2 gap-2 mb-2 text-[11px] leading-[18px]">
        <div className="grid grid-cols-[100px_1fr] gap-y-[2px]">
          <div className="contents">
            <span>Kode Unit</span>
            <b>: {data.kode_unit}</b>
          </div>
          <div className="contents">
            <span>No. Polisi</span>
            <b>: {data.no_polisi}</b>
          </div>
          <div className="contents">
            <span>Tanggal</span>
            <b>
               :{" "}
                {data.tanggal_berangkat && data.tanggal_kembali
                ? `${new Date(data.tanggal_berangkat).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "2-digit",
                })} s/d ${new Date(data.tanggal_kembali).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "2-digit",
                })}`
                : new Date(
                    data.tanggal_berangkat || data.tanggal_kembali
                ).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "2-digit",
                })}
            </b>
          </div>
        </div>

        <div className="grid grid-cols-[100px_1fr] gap-y-[2px]">
          <div className="contents">
            <span>Rute</span>
            <b>: {data.kode_rute}</b>
          </div>
          <div className="contents">
            <span>Driver</span>
            <b>: {data.driver}</b>
          </div>
          <div className="contents">
            <span>Crew</span>
            <b>: {data.crew}</b>
          </div>
        </div>
      </div>

      {/* TABEL BIAYA */}
      <p className="line1 border-t border-b text-[14px] mb-3 leading-[30px]">
        <b>No. Surat Jalan :</b> {data.no_surat_jalan}
      </p>
      <table className="w-full border text-[14px] mt-2">
        <thead className="bg-gray-100">
            <tr>
            <th className="border border-black px-2 py-1 text-center">BBM</th>
            <th className="border border-black px-2 py-1 text-center">Uang Makan</th>
            <th className="border border-black px-2 py-1 text-center">Parkir</th>
            <th className="border border-black px-2 py-1 text-center">Jumlah</th>
            </tr>
        </thead>
        <tbody>
            <tr>
            <td className="border border-black px-2 py-1">
                <div className="flex justify-between">
                <span>Rp.</span>
                <span>{formatRupiah(data.bbm)}</span>
                </div>
            </td>
            <td className="border border-black px-2 py-1">
                <div className="  ">
                <span>Rp.</span>
                <span>{formatRupiah(data.uang_makan)}</span>
                </div>
            </td>
            <td className="border border-black px-2 py-1">
                <div className="flex justify-between">
                <span>Rp.</span>
                <span>{formatRupiah(data.parkir)}</span>
                </div>
            </td>
            <td className="border border-black px-2 py-1 font-semibold">
                <div className="flex justify-between">
                <span>Rp.</span>
                <span>{formatRupiah(data.jumlah ?? 0)}</span>
                </div>
            </td>
            </tr>
        </tbody>
    </table>


      {/* INFORMASI TAMBAHAN */}
      <div className="line1 text-[14px] mb-3 ">
        <p className="leading-[50px]">
          <b>Kartu Etol :</b> {data.kartu_etoll || "-"}
        </p>
      </div>

      {/* TANDA TANGAN */}
      <p className="leading-[10px]">
          <b>Yogyakarta, {new Date(data.tanggal).toLocaleDateString("id-ID", {
                day: "2-digit",
                month: "short",
                year: "2-digit",
              })} </b>
        </p>
      <table className="w-full border text-[11px] mt-4">
        <thead>
          <tr>
            <th className="border px-2 py-1 text-center">Diterima,</th>
            <th className="border px-2 py-1 text-center">Dikeluarkan,</th>
            <th className="border px-2 py-1 text-center">Verified,</th>
          </tr>
          <tr>
            <th className="border px-2 py-1 text-center">Driver</th>
            <th className="border px-2 py-1 text-center">Kasir</th>
            <th className="border px-2 py-1 text-center">Finance</th>
          </tr>

        </thead>
        <tbody>
          <tr className="h-[100px] align-bottom">
            <td className="border px-2 py-1 text-center align-bottom">
              {data.driver}
            </td>
            <td className="border px-2 py-1 text-center align-bottom">
              {customUser?.name || ""}
            </td>
            <td className="border px-2 py-1 text-center"></td>
          </tr>
        </tbody>
      </table>

      <p className="text-right text-[10px] mt-2 italic">
        Dicetak: {new Date().toLocaleString("id-ID")}
      </p>

      <style media="print">{`
          @page {
          size: A4 portrait; /* ✅ ubah ke portrait */
          margin: 2mm 4mm 2mm 4mm; /* ✅ margin lebih proporsional untuk A5 */
        }

          html, body {
            width: 210mm;
            height: 297mm;
            margin: 0;
            padding: 0;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 12pt;
            line-height: 1.15;
            overflow: hidden !important;
          }

          * {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .print-container {
            font-size: 12pt !important;
            line-height: 1.15 !important;
            max-height: 195mm !important;
            overflow: hidden !important;
          }

          body .print-container {
            transform: translateX(-2mm) !important; /* 🔹 geser semua isi ke kiri sedikit */
            width: calc(100% + 4mm) !important;     /* 🔹 biar tidak potong kanan */
            box-sizing: border-box !important;
          }

          /* === Tambah jarak JUDUL === */
          h2.text-center.font-bold.underline.mb-1 {
            font-size: 16pt !important;
          }

          /* === Tambah jarak antara NO SJ dan INFO UTAMA === */
          p.text-center.font-semibold.mb-2 {
            font-size: 14pt !important;
            margin-bottom: 10mm !important; /* 🔹 dari sebelumnya 4px jadi 10mm */
          }

          /* === INFO UTAMA === */
          .grid.grid-cols-2 > div {
            font-size: 12pt !important; /* 🔹 ukuran teks utama lebih besar */
            line-height: 1.25 !important;
          }

          /* Beri jarak sedikit biar tidak padat */
          .grid.grid-cols-2 {
            margin-bottom: 6mm !important;
          }

          .line1 {
            font-size: 14pt !important;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14pt;
          }

          td, th {
            border: 1px solid black;
            padding: 1px 3px;
            font-size: 14pt;
          }

          .text-right {
            text-align: right !important;
          }

          .italic {
            font-style: italic !important;
          }
        }
      `}</style>
    </div>
  );
}
