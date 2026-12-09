-- MediNexus AI: Idempotent First Central Network Administrator Bootstrap
-- PREREQUISITE:
--   1. Create the administrator user securely in Supabase Dashboard:
--      Authentication -> Users -> Add user (enable "Auto Confirm User").
--   2. Replace 'admin@your-hospital-network.org' below with that exact email.
--   3. Run this script in Supabase Dashboard -> SQL Editor (or via supabase db query --remote).
--   Never commit real passwords or service-role keys into Git.

DO $$
DECLARE
  v_admin_email TEXT := 'admin@your-hospital-network.org';
  v_admin_name  TEXT := 'Central Network Administrator';
  v_user_id     UUID;
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE LOWER(email) = LOWER(TRIM(v_admin_email))
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Auth user "%" not found in auth.users. Create the user in Supabase Dashboard -> Authentication -> Users first.', v_admin_email;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, hospital_id, department, is_active)
  VALUES (
    v_user_id,
    LOWER(TRIM(v_admin_email)),
    v_admin_name,
    'central_admin',
    NULL,
    'Central Command & Network Operations',
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
    SET role = 'central_admin',
        hospital_id = NULL,
        is_active = TRUE,
        full_name = EXCLUDED.full_name;

  INSERT INTO public.platform_admins (user_id, clearance_level)
  VALUES (v_user_id, 'central_command')
  ON CONFLICT (user_id) DO UPDATE
    SET clearance_level = 'central_command';
END $$;
