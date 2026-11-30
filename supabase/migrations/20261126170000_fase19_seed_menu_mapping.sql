-- ============================================================
-- FASE 19 — SEED MENU "MAPPING AKUN KAS HARIAN"
-- ------------------------------------------------------------
-- Menu sidebar diambil dari tabel `menus` (via getMenus()),
-- BUKAN dari src/data/menus.json. Baris ini perlu ada di DB
-- agar menu muncul di sidebar di bawah grup Accounting.
-- ============================================================

INSERT INTO public.menus (label, path, access, component, parent, order_index)
SELECT
    'Mapping Akun Kas Harian',
    '/mapping-akun-kas-harian',
    'Accounting -> Akun Mapping',
    'accounting/kas-harian-mapping/KasHarianMappingPage',
    parent.id,
    1
FROM public.menus parent
WHERE parent.label = 'Accounting'
  AND parent.parent IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM public.menus m
      WHERE m.path = '/mapping-akun-kas-harian'
  );
