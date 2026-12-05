-- =====================================================
-- Seed menu grup "Tools" + submenu Konversi Rekening Koran
-- Idempotent: aman dijalankan berulang (checkpath dulu)
-- =====================================================

-- 1) Grup induk "Tools" (parent NULL) — hanya jika belum ada
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.menus WHERE label = 'Tools' AND parent IS NULL) THEN
        INSERT INTO public.menus (label, path, access, icon, "order", order_index, component)
        VALUES ('Tools', '/tools', 'Tools', 'FaTools', 999, 999, 'Tools');
    ELSE
        -- sudah ada (mungkin icon NULL dari versi sebelumnya) → pastikan icon FaTools
        UPDATE public.menus SET icon = 'FaTools'
         WHERE label = 'Tools' AND parent IS NULL AND (icon IS NULL OR icon <> 'FaTools');
    END IF;
END $$;

-- 2) Cari id grup Tools (packing ke variabel via subquery per-baris)
DO $$
DECLARE
    v_tools uuid;
BEGIN
    SELECT id INTO v_tools FROM public.menus
     WHERE label = 'Tools' AND parent IS NULL
     LIMIT 1;

    -- submenu pertama: halaman Tools (akses 'Tools')
    IF v_tools IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.menus WHERE path = '/tools'
    ) THEN
        INSERT INTO public.menus (label, path, access, component, parent, order_index)
        VALUES ('Tools', '/tools', 'Tools', 'Tools', v_tools,
                COALESCE((SELECT MAX(order_index) FROM public.menus WHERE parent = v_tools), 0) + 1);
    END IF;

    -- submenu kedua: Konversi Rekening Koran (akses 'Tools -> Konversi')
    IF v_tools IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.menus WHERE path = '/konversi'
    ) THEN
        INSERT INTO public.menus (label, path, access, component, parent, order_index)
        VALUES ('Konversi Rekening Koran', '/konversi', 'Tools -> Konversi',
                'tools/KonversiPage', v_tools,
                COALESCE((SELECT MAX(order_index) FROM public.menus WHERE parent = v_tools), 0) + 1);
    END IF;
END $$;

-- 3) Beri akses ke role Administrator + semua custom_users role Administrator
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.custom_roles WHERE name = 'Administrator')
       AND NOT EXISTS (SELECT 1 FROM public.custom_roles
                        WHERE name = 'Administrator'
                          AND access @> ARRAY['Tools', 'Tools -> Konversi']) THEN
        UPDATE public.custom_roles
           SET access = access || ARRAY['Tools', 'Tools -> Konversi']
         WHERE name = 'Administrator'
           AND NOT (access @> ARRAY['Tools', 'Tools -> Konversi']);
    END IF;

    IF EXISTS (SELECT 1 FROM public.custom_users WHERE role = 'Administrator')
       AND NOT EXISTS (SELECT 1 FROM public.custom_users
                        WHERE role = 'Administrator'
                          AND access @> ARRAY['Tools', 'Tools -> Konversi']) THEN
        UPDATE public.custom_users
           SET access = access || ARRAY['Tools', 'Tools -> Konversi']
         WHERE role = 'Administrator'
           AND NOT (access @> ARRAY['Tools', 'Tools -> Konversi']);
    END IF;
END $$;
