-- =====================================================
-- 鎖定私有資料表，並移除 006 的全開規則
-- 網站的資料存取都走伺服器端 service role（不受 RLS 限制），
-- 因此 anon / authenticated 不需要這些資料表的任何權限。
-- =====================================================
BEGIN;

-- 1. 移除 customers 與 otp_tokens 的所有規則
--    （正式環境的規則名稱與 006 不同，因此逐一列出後刪除）
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('customers', 'otp_tokens')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- 2. 私有資料表：開啟 RLS，並撤銷公開角色的權限
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'customers', 'otp_tokens', 'orders', 'order_items', 'order_status_log',
    'admin_users', 'roles', 'permissions', 'role_permissions',
    'admin_activity_logs', 'inventory_adjustments'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;

  -- 3. 商品相關資料表：公開唯讀
  FOREACH t IN ARRAY ARRAY[
    'products', 'product_categories', 'product_options',
    'product_option_values', 'product_variants'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated', t);
      IF t <> 'products' THEN
        EXECUTE format('DROP POLICY IF EXISTS "Public read" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Public read" ON public.%I FOR SELECT USING (true)', t);
      END IF;
    END IF;
  END LOOP;
END $$;

-- 4. 庫存與維護函式只允許伺服器端呼叫
DO $$
DECLARE
  f REGPROCEDURE;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('deduct_product_stock', 'cleanup_expired_otps', 'generate_order_id')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

-- 5. 圖片上傳走伺服器端，移除任何登入者都能改檔案的規則
DROP POLICY IF EXISTS "Authenticated Upload" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Update" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Delete" ON storage.objects;

COMMIT;

-- 驗證：rls 都應為 true；anon_read 只有五張商品資料表為 true；anon_write 都應為 false
SELECT c.relname AS table_name, c.relrowsecurity AS rls,
  has_table_privilege('anon', c.oid, 'SELECT') AS anon_read,
  has_table_privilege('anon', c.oid, 'INSERT') OR has_table_privilege('anon', c.oid, 'UPDATE')
    OR has_table_privilege('anon', c.oid, 'DELETE') AS anon_write
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1;
