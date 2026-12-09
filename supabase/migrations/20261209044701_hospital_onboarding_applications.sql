-- Migration 0008: Hospital & Clinic Onboarding Applications (Additive)
-- Stores public registration requests safely with server-side Edge Function intake
-- and Central Network Administrator-only review, approval, and admin invitation.

CREATE TABLE IF NOT EXISTS public.hospital_onboarding_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_type TEXT NOT NULL DEFAULT 'hospital' CHECK (facility_type IN ('hospital', 'clinic')),
  hospital_name TEXT NOT NULL,
  facility_code TEXT NOT NULL,
  license_number TEXT NOT NULL,
  facility_category TEXT NOT NULL DEFAULT 'General Hospital',
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  contact_person_name TEXT NOT NULL,
  official_email TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  bed_capacity INTEGER NOT NULL DEFAULT 50 CHECK (bed_capacity >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'info_required', 'approved', 'rejected')),
  review_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  approved_hospital_id UUID REFERENCES public.hospitals(id) ON DELETE SET NULL,
  invited_admin_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active or pending registrations for the same licence or facility code
CREATE UNIQUE INDEX IF NOT EXISTS idx_onboarding_apps_unique_pending_license
  ON public.hospital_onboarding_applications (LOWER(TRIM(license_number)))
  WHERE status IN ('pending', 'under_review', 'info_required', 'approved');

CREATE UNIQUE INDEX IF NOT EXISTS idx_onboarding_apps_unique_pending_code
  ON public.hospital_onboarding_applications (UPPER(TRIM(facility_code)))
  WHERE status IN ('pending', 'under_review', 'info_required', 'approved');

CREATE INDEX IF NOT EXISTS idx_onboarding_apps_status_created
  ON public.hospital_onboarding_applications (status, created_at DESC);

ALTER TABLE public.hospital_onboarding_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Central admin can view onboarding applications" ON public.hospital_onboarding_applications;
CREATE POLICY "Central admin can view onboarding applications"
  ON public.hospital_onboarding_applications
  FOR SELECT
  TO authenticated
  USING (
    public.is_central_admin()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS "Central admin can update onboarding applications" ON public.hospital_onboarding_applications;
CREATE POLICY "Central admin can update onboarding applications"
  ON public.hospital_onboarding_applications
  FOR UPDATE
  TO authenticated
  USING (
    public.is_central_admin()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = TRUE
    )
  )
  WITH CHECK (
    public.is_central_admin()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = TRUE
    )
  );

-- Direct client INSERT/DELETE is intentionally disallowed; public submissions
-- are validated and persisted exclusively via the hospital-onboarding Edge Function.
REVOKE ALL ON TABLE public.hospital_onboarding_applications FROM PUBLIC;
REVOKE ALL ON TABLE public.hospital_onboarding_applications FROM anon;
GRANT SELECT, UPDATE ON TABLE public.hospital_onboarding_applications TO authenticated;
GRANT ALL ON TABLE public.hospital_onboarding_applications TO service_role;
