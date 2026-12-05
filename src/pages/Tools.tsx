import { Link } from "react-router-dom";
import { FiTool, FiFileText, FiChevronRight } from "react-icons/fi";

interface ToolCard {
  title: string;
  desc: string;
  path: string;
  icon: React.ReactNode;
  ready: boolean;
}

const TOOLS: ToolCard[] = [
  {
    title: "Konversi Rekening Koran",
    desc: "Upload Excel mutasi bank (BCA), konversi keterangan kolom C menjadi teks bersih siap tempel ke kolom J. Satu file aktif, upload baru otomatis mengganti yang lama.",
    path: "/konversi",
    icon: <FiFileText size={22} />,
    ready: true,
  },
];

export default function ToolsPage() {
  return (
    <div className="p-4">
      <div className="mb-4 flex items-center gap-2">
        <FiTool size={20} />
        <h1 className="text-lg font-semibold">Tools</h1>
      </div>
      <p className="text-sm text-gray-500 mb-4">
        Kumpulan alat bantu internal. Pilih salah satu tools di bawah.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((t) => (
          <Link
            key={t.path}
            to={t.path}
            className="group border rounded-lg bg-white p-4 hover:border-blue-500 hover:shadow-sm transition"
          >
            <div className="flex items-start gap-3">
              <div className="text-blue-600 mt-0.5">{t.icon}</div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm">{t.title}</h2>
                  <FiChevronRight className="text-gray-400 group-hover:text-blue-600" />
                </div>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">{t.desc}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
