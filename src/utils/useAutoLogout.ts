import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { clearCustomUserSession } from "../lib/authUser";

export function useAutoLogout(timeoutMs = 2 * 60 * 60 * 1000) {
  const navigate = useNavigate();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityWriteRef = useRef<number>(0);

  useEffect(() => {
    const performLogout = () => {
      if (window.location.pathname === "/login") return;
      clearCustomUserSession();
      navigate("/login");
    };

    const scheduleCheck = (delayMs: number) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (window.location.pathname === "/login") return;
        const expiry = Number(localStorage.getItem("session_expiry"));
        // Penting: jika tab lain masih aktif memperpanjang session_expiry, JANGAN hapus custom_user!
        if (expiry && !isNaN(expiry) && Date.now() < expiry) {
          scheduleCheck(Math.max(1000, expiry - Date.now()));
          return;
        }
        performLogout();
      }, delayMs);
    };

    const resetTimer = () => {
      if (window.location.pathname === "/login") return;
      if (!localStorage.getItem("custom_user")) return;

      const now = Date.now();
      // Throttle penulisan localStorage agar ringan saat mousemove
      if (now - lastActivityWriteRef.current < 5000 && timerRef.current) return;
      lastActivityWriteRef.current = now;

      const nextExpiry = now + timeoutMs;
      localStorage.setItem("session_expiry", String(nextExpiry));
      scheduleCheck(timeoutMs);
    };

    const checkExpiry = () => {
      if (window.location.pathname === "/login") return;
      if (!localStorage.getItem("custom_user")) {
        performLogout();
        return;
      }

      const expiry = Number(localStorage.getItem("session_expiry"));
      if (!expiry || isNaN(expiry)) {
        localStorage.setItem("session_expiry", String(Date.now() + timeoutMs));
        scheduleCheck(timeoutMs);
        return;
      }

      if (Date.now() > expiry) {
        performLogout();
      } else if (!timerRef.current) {
        scheduleCheck(Math.max(1000, expiry - Date.now()));
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (window.location.pathname === "/login") return;
      if (e.key === "custom_user" && !e.newValue) {
        clearCustomUserSession();
        navigate("/login");
      }
    };

    const events = ["mousemove", "keydown", "scroll", "click"];
    events.forEach((event) => window.addEventListener(event, resetTimer));
    window.addEventListener("storage", handleStorageSync);

    checkExpiry();
    const interval = setInterval(checkExpiry, 60 * 1000);

    return () => {
      events.forEach((event) => window.removeEventListener(event, resetTimer));
      window.removeEventListener("storage", handleStorageSync);
      if (timerRef.current) clearTimeout(timerRef.current);
      clearInterval(interval);
    };
  }, [navigate, timeoutMs]);
}
