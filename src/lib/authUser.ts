import { supabase } from "./supabaseClient";
import bcrypt from "bcryptjs";

const SESSION_TIMEOUT_MS = 2 * 60 * 60 * 1000;
let cachedCustomUserId: string | null = null;

// ✅ Fungsi login manual pakai custom_users
export async function authenticateUser(name: string, password: string) {
  const { data: user, error } = await supabase
    .from("custom_users") // ✅ HARUS dari custom_users
    .select("id, name, password, role, access, entity_id")
    .eq("name", name)
    .maybeSingle();

  if (error) throw new Error("Gagal mengambil data user");
  if (!user) throw new Error("Username tidak ditemukan");

  const passwordMatches = bcrypt.compareSync(password, user.password);
  if (!passwordMatches) throw new Error("Password salah");

  localStorage.setItem("custom_user", JSON.stringify(user));
  localStorage.setItem("session_expiry", String(Date.now() + SESSION_TIMEOUT_MS));
  cachedCustomUserId = user.id ? String(user.id) : null;
  return user; // ✅ ini yang kamu simpan ke localStorage
}

// ✅ Bersihkan sesi penuh saat logout / auto-logout
export function clearCustomUserSession() {
  cachedCustomUserId = null;
  localStorage.removeItem("custom_user");
  localStorage.removeItem("session_expiry");
}

// ✅ Ambil user dari localStorage
export function getCustomUser() {
  const stored = localStorage.getItem("custom_user");
  try {
    const parsed = stored ? JSON.parse(stored) : null;
    if (parsed?.id) {
      cachedCustomUserId = String(parsed.id);
    }
    return parsed;
  } catch {
    return null;
  }
}

// ✅ Ambil hanya ID user (dengan fallback memori tab aktif selama sesi belum logout)
export function getCustomUserId(): string | null {
  const customUser = getCustomUser();
  if (customUser?.id) return String(customUser.id);
  const expiry = Number(localStorage.getItem("session_expiry"));
  if (cachedCustomUserId && (!expiry || Date.now() <= expiry)) {
    return cachedCustomUserId;
  }
  return null;
}

// ✅ Pastikan user_id wajib ada sebelum simpan transaksi; bila sesi benar-benar habis, tolak & arahkan login
export function requireActiveUserId(fallbackId?: string | null): string | null {
  const uid = getCustomUserId() || (fallbackId ? String(fallbackId).trim() : "");
  if (!uid) {
    alert("Sesi login telah berakhir. Silakan login kembali sebelum menyimpan transaksi.");
    window.location.href = "/login";
    return null;
  }
  return uid;
}

// ✅ Map id -> name custom_users, untuk menampilkan "Input Oleh" sebagai NAMA.
// journals.user_id = custom_users.id (mis. "19"), jadi render harus lewat map ini.
export async function fetchUserNameMap(): Promise<Record<string, string>> {
  const { data } = await supabase.from("custom_users").select("id, name");
  const map: Record<string, string> = {};
  for (const u of (data ?? []) as Array<{ id: string; name: string | null }>) {
    map[String(u.id)] = u.name ?? "";
  }
  return map;
}

// ✅ Terima kode user mentah ("19") atau nama ("Yeni_kasir"); balikkan nama.
export function resolveUserName(
  raw: string | null | undefined,
  idToName: Record<string, string>,
): string {
  const v = (raw ?? "").trim();
  if (!v) return "-";
  const byId = idToName[v];
  if (byId) return byId;
  const byName = Object.values(idToName).find(
    (n) => n.toLowerCase() === v.toLowerCase(),
  );
  return byName ?? v;
}