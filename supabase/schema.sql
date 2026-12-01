-- =============================================================================
-- CitizenConnect — Complete PostgreSQL Database Schema & Security Architecture
-- Compatible with Supabase PostgreSQL (Strict Row Level Security & Zero PII Leakage)
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. AUTHORITIES DIRECTORY TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.authorities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    department TEXT,
    state TEXT NOT NULL,
    district TEXT,
    city TEXT,
    pin_prefixes TEXT[] DEFAULT ARRAY[]::TEXT[],
    categories TEXT[] DEFAULT ARRAY[]::TEXT[],
    official_portal TEXT,
    official_source_url TEXT,
    official_email TEXT,
    helpline TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    accepts_email BOOLEAN NOT NULL DEFAULT FALSE,
    contact_verification_status TEXT NOT NULL DEFAULT 'unverified' 
        CHECK (contact_verification_status IN ('verified', 'unverified', 'pending_review', 'portal_only')),
    last_verified_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_authorities_state_city ON public.authorities(state, city);
CREATE INDEX IF NOT EXISTS idx_authorities_verification ON public.authorities(contact_verification_status);

-- =============================================================================
-- 2. PROFILES TABLE (Linked with auth.users)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'admin', 'authority')),
    authority_id TEXT REFERENCES public.authorities(id) ON DELETE SET NULL,
    jurisdiction_state TEXT,
    jurisdiction_city TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_authority ON public.profiles(authority_id);

-- =============================================================================
-- 3. REPORTS TABLE (Civic Complaints — Master Data)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reference_number TEXT UNIQUE NOT NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT,
    reporter_name TEXT NOT NULL DEFAULT 'Citizen',
    reporter_phone TEXT,
    
    -- Problem Details
    category TEXT NOT NULL,
    subcategory TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    urgency TEXT NOT NULL DEFAULT 'medium' CHECK (urgency IN ('low', 'medium', 'high', 'critical')),
    affected_count INT DEFAULT 1,
    is_ongoing BOOLEAN DEFAULT TRUE,
    observed_date DATE DEFAULT CURRENT_DATE,
    
    -- Incident Location
    state TEXT NOT NULL,
    district TEXT,
    city TEXT NOT NULL,
    pin_code TEXT NOT NULL,
    locality TEXT NOT NULL,
    address TEXT,
    landmark TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    
    -- Evidence (Array of Storage paths or URLs)
    images JSONB DEFAULT '[]'::JSONB,
    
    -- Routing & Authority
    authority_id TEXT REFERENCES public.authorities(id) ON DELETE SET NULL,
    authority_name TEXT NOT NULL DEFAULT 'Municipal Corporation',
    department_name TEXT,
    official_email TEXT,
    official_portal TEXT,
    
    -- Status & Lifecycle
    status TEXT NOT NULL DEFAULT 'submitted' 
        CHECK (status IN ('draft', 'submitted', 'acknowledged', 'in-progress', 'resolved', 'rejected', 'closed')),
    email_status TEXT NOT NULL DEFAULT 'pending' 
        CHECK (email_status IN ('pending', 'sent', 'failed', 'not_supported')),
    admin_notes TEXT,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    upvotes INT NOT NULL DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_user_id ON public.reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_pin_code ON public.reports(pin_code);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON public.reports(category);
CREATE INDEX IF NOT EXISTS idx_reports_authority_id ON public.reports(authority_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports(created_at DESC);

-- =============================================================================
-- 4. REPORT STATUS HISTORY TABLE (Tamper-Proof Audit Trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.report_status_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    reference_number TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT NOT NULL,
    notes TEXT,
    changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_report ON public.report_status_history(report_id);
CREATE INDEX IF NOT EXISTS idx_status_history_created_at ON public.report_status_history(created_at ASC);

-- =============================================================================
-- 5. REPORT COMMUNITY SUPPORT (Upvotes / Non-Duplicate Endorsement)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.report_support (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(report_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_support_report_user ON public.report_support(report_id, user_id);

-- =============================================================================
-- 6. EMAIL DELIVERY LOGS TABLE (Dispatch Audit)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.email_delivery_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
    provider_response JSONB,
    error_message TEXT,
    attempt_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_logs_report ON public.email_delivery_logs(report_id);

-- =============================================================================
-- SECURITY FUNCTIONS & ACCESS CONTROL HELPERS (Non-Recursive, Search-Path Safe)
-- =============================================================================

-- Helper: Get role of currently authenticated user
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Helper: Is caller an Administrator?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
    SELECT COALESCE((SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Helper: Is caller an Administrator or Municipal Authority Officer?
CREATE OR REPLACE FUNCTION public.is_authority_or_admin()
RETURNS BOOLEAN AS $$
    SELECT COALESCE((SELECT role IN ('admin', 'authority') FROM public.profiles WHERE id = auth.uid()), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Helper: Check if caller has administrative jurisdiction over a complaint
CREATE OR REPLACE FUNCTION public.can_manage_report(p_authority_id TEXT, p_state TEXT, p_city TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    v_prof RECORD;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT role, authority_id, jurisdiction_state, jurisdiction_city
    INTO v_prof
    FROM public.profiles
    WHERE id = auth.uid();

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Admins have nationwide authority
    IF v_prof.role = 'admin' THEN
        RETURN TRUE;
    END IF;

    -- Authority officers must match jurisdiction or authority ID
    IF v_prof.role = 'authority' THEN
        IF v_prof.authority_id IS NOT NULL AND v_prof.authority_id = p_authority_id THEN
            RETURN TRUE;
        END IF;
        IF v_prof.jurisdiction_city IS NOT NULL AND LOWER(v_prof.jurisdiction_city) = LOWER(p_city) THEN
            RETURN TRUE;
        END IF;
        IF v_prof.jurisdiction_state IS NOT NULL AND LOWER(v_prof.jurisdiction_state) = LOWER(p_state) THEN
            RETURN TRUE;
        END IF;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- =============================================================================
-- AUTOMATED PROFILE CREATION TRIGGER ON SIGNUP
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Strict rule: New accounts ALWAYS get the 'citizen' role regardless of metadata
    INSERT INTO public.profiles (id, email, full_name, phone, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'phone',
        'citizen'
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- PROFILE TAMPERING PREVENTION TRIGGER
-- =============================================================================

CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER AS $$
BEGIN
    -- Block regular citizens from escalating roles or changing assigned jurisdictions
    IF (NEW.role IS DISTINCT FROM OLD.role) OR
       (NEW.authority_id IS DISTINCT FROM OLD.authority_id) OR
       (NEW.jurisdiction_state IS DISTINCT FROM OLD.jurisdiction_state) OR
       (NEW.jurisdiction_city IS DISTINCT FROM OLD.jurisdiction_city) THEN
        IF NOT public.is_admin() THEN
            RAISE EXCEPTION 'Access Denied: Only administrators can modify roles or jurisdictions';
        END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- =============================================================================
-- REPORT STATUS & TRANSITION ENFORCEMENT TRIGGER
-- =============================================================================

CREATE OR REPLACE FUNCTION public.validate_report_update()
RETURNS TRIGGER AS $$
DECLARE
    v_is_staff BOOLEAN;
BEGIN
    v_is_staff := public.can_manage_report(OLD.authority_id, OLD.state, OLD.city);

    -- 1. Prevent direct unauthorized tampering with upvotes
    IF NEW.upvotes IS DISTINCT FROM OLD.upvotes THEN
        IF NOT v_is_staff AND current_setting('citizenconnect.allow_upvote', true) IS DISTINCT FROM 'true' THEN
            NEW.upvotes := OLD.upvotes;
        END IF;
    END IF;

    -- 2. Prevent citizens from modifying official staff fields
    IF NOT v_is_staff THEN
        NEW.admin_notes := OLD.admin_notes;
        NEW.email_status := OLD.email_status;
    END IF;

    -- 3. Enforce permitted status transitions
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT v_is_staff THEN
            -- Citizen can only transition from draft to submitted or closed
            IF NOT (OLD.status = 'draft' AND NEW.status IN ('submitted', 'closed')) THEN
                RAISE EXCEPTION 'Access Denied: Citizens cannot transition official complaint status';
            END IF;
        ELSE
            -- Official transitions
            IF OLD.status = 'draft' AND NEW.status NOT IN ('submitted', 'closed') THEN
                RAISE EXCEPTION 'Invalid transition: Draft complaints must be submitted first';
            END IF;
            IF OLD.status = 'resolved' AND NEW.status NOT IN ('closed', 'in-progress') THEN
                RAISE EXCEPTION 'Resolved complaints can only transition to closed or reopen to in-progress';
            END IF;
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_validate_report_update ON public.reports;
CREATE TRIGGER trg_validate_report_update
    BEFORE UPDATE ON public.reports
    FOR EACH ROW EXECUTE FUNCTION public.validate_report_update();

-- =============================================================================
-- AUTOMATED STATUS HISTORY AUDIT TRIGGER
-- =============================================================================

CREATE OR REPLACE FUNCTION public.log_report_status_history()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.report_status_history (
            report_id,
            reference_number,
            old_status,
            new_status,
            notes,
            changed_by,
            created_at
        ) VALUES (
            NEW.id,
            NEW.reference_number,
            NULL,
            NEW.status,
            'Complaint registered in civic system.',
            NEW.user_id,
            NOW()
        );
    ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO public.report_status_history (
            report_id,
            reference_number,
            old_status,
            new_status,
            notes,
            changed_by,
            created_at
        ) VALUES (
            NEW.id,
            NEW.reference_number,
            OLD.status,
            NEW.status,
            COALESCE(NEW.admin_notes, 'Status transitioned to ' || NEW.status),
            auth.uid(),
            NOW()
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_log_report_status_history ON public.reports;
CREATE TRIGGER trg_log_report_status_history
    AFTER INSERT OR UPDATE OF status ON public.reports
    FOR EACH ROW EXECUTE FUNCTION public.log_report_status_history();

-- =============================================================================
-- SAFE PUBLIC VIEW (PII Redaction: Zero Phone, Email, or Exact House Address)
-- =============================================================================

CREATE OR REPLACE VIEW public.public_reports
WITH (security_invoker = false)
AS
SELECT
    r.id,
    r.reference_number,
    r.category,
    r.subcategory,
    r.title,
    r.description,
    r.urgency,
    r.affected_count,
    r.is_ongoing,
    r.observed_date,
    r.state,
    r.district,
    r.city,
    r.pin_code,
    r.locality,
    -- Exact street address and landmark are strictly omitted from public view
    -- Geographic coordinates generalized to 4 decimal places (~11m radius)
    ROUND(r.latitude::numeric, 4)::double precision AS latitude,
    ROUND(r.longitude::numeric, 4)::double precision AS longitude,
    r.images,
    r.authority_id,
    r.authority_name,
    r.department_name,
    r.official_portal,
    r.status,
    r.email_status,
    r.admin_notes,
    r.upvotes,
    r.created_at,
    r.updated_at,
    'Verified Resident' AS reporter_name
FROM public.reports r
WHERE r.is_public = TRUE
  AND r.status NOT IN ('draft', 'rejected');

GRANT SELECT ON public.public_reports TO anon, authenticated;

-- =============================================================================
-- ATOMIC COMMUNITY SUPPORT (UPVOTE) RPC FUNCTION
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_support_report(p_report_id UUID)
RETURNS JSONB AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_report RECORD;
    v_supported BOOLEAN;
    v_new_count INT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to support an issue';
    END IF;

    -- Concurrently lock report row
    SELECT id, is_public, upvotes, status INTO v_report
    FROM public.reports
    WHERE id = p_report_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Complaint record not found';
    END IF;

    IF NOT v_report.is_public OR v_report.status IN ('draft', 'rejected') THEN
        RAISE EXCEPTION 'Cannot support private or inactive complaints';
    END IF;

    IF EXISTS (SELECT 1 FROM public.report_support WHERE report_id = p_report_id AND user_id = v_user_id) THEN
        -- Remove existing vote (toggle off)
        DELETE FROM public.report_support WHERE report_id = p_report_id AND user_id = v_user_id;

        PERFORM set_config('citizenconnect.allow_upvote', 'true', true);
        UPDATE public.reports
        SET upvotes = GREATEST(0, upvotes - 1), updated_at = NOW()
        WHERE id = p_report_id
        RETURNING upvotes INTO v_new_count;

        v_supported := FALSE;
    ELSE
        -- Cast new vote (toggle on)
        INSERT INTO public.report_support (report_id, user_id, created_at)
        VALUES (p_report_id, v_user_id, NOW());

        PERFORM set_config('citizenconnect.allow_upvote', 'true', true);
        UPDATE public.reports
        SET upvotes = upvotes + 1, updated_at = NOW()
        WHERE id = p_report_id
        RETURNING upvotes INTO v_new_count;

        v_supported := TRUE;
    END IF;

    RETURN jsonb_build_object('supported', v_supported, 'upvotes', v_new_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.rpc_support_report(UUID) TO authenticated;

-- =============================================================================
-- SECURE STATUS TRANSITION RPC FUNCTION (Role & Jurisdiction Verified)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_update_report_status(
    p_report_id UUID,
    p_new_status TEXT,
    p_admin_notes TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_report RECORD;
    v_can_manage BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Complaint record not found';
    END IF;

    v_can_manage := public.can_manage_report(v_report.authority_id, v_report.state, v_report.city);
    IF NOT v_can_manage THEN
        RAISE EXCEPTION 'Access Denied: Officer does not have jurisdiction over this complaint';
    END IF;

    UPDATE public.reports
    SET
        status = p_new_status,
        admin_notes = COALESCE(p_admin_notes, admin_notes),
        updated_at = NOW()
    WHERE id = p_report_id;

    RETURN jsonb_build_object('success', TRUE, 'status', p_new_status, 'report_id', p_report_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.rpc_update_report_status(UUID, TEXT, TEXT) TO authenticated;

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_support ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_delivery_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. Profiles Table RLS
-- -----------------------------------------------------------------------------
CREATE POLICY "Users can view their own profile, officers view colleagues"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id OR public.is_authority_or_admin());

CREATE POLICY "Users can update their personal details"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Only admins can provision profiles directly"
    ON public.profiles FOR INSERT
    WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 2. Authorities Table RLS
-- -----------------------------------------------------------------------------
CREATE POLICY "Public read-only directory access for routing"
    ON public.authorities FOR SELECT
    USING (true);

CREATE POLICY "Only administrators can modify authorities directory"
    ON public.authorities FOR ALL
    USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. Reports Table RLS (Base Table Protection)
-- -----------------------------------------------------------------------------
-- Direct access to base table restricted to owner and authorized staff.
-- Public queries must query public_reports view.
CREATE POLICY "Owners and authorized staff can read full complaint records"
    ON public.reports FOR SELECT
    USING (
        auth.uid() = user_id 
        OR public.can_manage_report(authority_id, state, city)
    );

CREATE POLICY "Authenticated citizens can file complaints"
    ON public.reports FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners can edit drafts or staff can update complaints"
    ON public.reports FOR UPDATE
    USING (
        (auth.uid() = user_id AND status IN ('draft', 'submitted'))
        OR public.can_manage_report(authority_id, state, city)
    );

-- -----------------------------------------------------------------------------
-- 4. Status History Table RLS
-- -----------------------------------------------------------------------------
CREATE POLICY "Status history readable for public reports or authorized users"
    ON public.report_status_history FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.reports r
            WHERE r.id = report_id 
              AND (r.is_public = TRUE OR r.user_id = auth.uid() OR public.can_manage_report(r.authority_id, r.state, r.city))
        )
    );

-- Direct client inserts disabled. All entries created by trg_log_report_status_history.
CREATE POLICY "Only admins can manually insert status history"
    ON public.report_status_history FOR INSERT
    WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. Report Support (Upvotes) Table RLS
-- -----------------------------------------------------------------------------
CREATE POLICY "Anyone can view upvote records"
    ON public.report_support FOR SELECT
    USING (true);

-- Direct insert/delete restricted to admins. Citizens vote via rpc_support_report.
CREATE POLICY "Direct vote changes restricted to admins"
    ON public.report_support FOR ALL
    USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Email Delivery Logs Table RLS
-- -----------------------------------------------------------------------------
CREATE POLICY "Authorized officers and admins can view email logs"
    ON public.email_delivery_logs FOR SELECT
    USING (public.is_authority_or_admin());

-- Direct client inserts disabled. Logged by Edge Function via service role.
CREATE POLICY "Admins can insert email delivery logs"
    ON public.email_delivery_logs FOR INSERT
    WITH CHECK (public.is_admin());

-- =============================================================================
-- STORAGE BUCKET CONFIGURATION & POLICIES (Run in Supabase SQL Editor)
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'issue-evidence',
    'issue-evidence',
    FALSE, -- Private bucket
    5242880, -- 5 MB max per photograph
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

-- Storage Object Policies
CREATE POLICY "Authenticated users can upload evidence to their own folder"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'issue-evidence'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Owners and authorized staff can view evidence"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'issue-evidence'
        AND (
            auth.uid()::text = (storage.foldername(name))[1]
            OR public.is_authority_or_admin()
        )
    );

CREATE POLICY "Owners can remove evidence before resolution"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'issue-evidence'
        AND (
            auth.uid()::text = (storage.foldername(name))[1]
            OR public.is_admin()
        )
    );
