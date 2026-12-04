-- Migration 0002: Row Level Security (RLS) Policies & Multi-Tenant Helpers

CREATE OR REPLACE FUNCTION auth_is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(
    (SELECT is_super_admin FROM profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION auth_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT DISTINCT org_id
  FROM memberships
  WHERE user_id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION auth_branch_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT DISTINCT b.id
  FROM branches b
  JOIN memberships m ON m.org_id = b.org_id
  WHERE m.user_id = auth.uid()
    AND m.is_active = true
    AND (m.branch_id IS NULL OR m.branch_id = b.id);
$$;

CREATE OR REPLACE FUNCTION auth_has_role(target_org_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE user_id = auth.uid()
      AND org_id = target_org_id
      AND is_active = true
      AND role = ANY(allowed_roles)
  );
$$;

-- Enable RLS on all tables
ALTER TABLE saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE trials ENABLE ROW LEVEL SECURITY;
ALTER TABLE trainers ENABLE ROW LEVEL SECURITY;
ALTER TABLE pt_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE pt_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pt_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminders_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- SaaS plans readable by authenticated users, writable by super_admin
CREATE POLICY saas_plans_read ON saas_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY saas_plans_admin ON saas_plans FOR ALL TO authenticated USING (auth_is_super_admin());

-- Organizations & Subscriptions
CREATE POLICY org_select ON organizations FOR SELECT TO authenticated
  USING (auth_is_super_admin() OR id IN (SELECT auth_org_ids()));
CREATE POLICY org_update ON organizations FOR UPDATE TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(id, ARRAY['owner']));
CREATE POLICY org_admin_all ON organizations FOR ALL TO authenticated
  USING (auth_is_super_admin());

CREATE POLICY org_sub_select ON org_subscriptions FOR SELECT TO authenticated
  USING (auth_is_super_admin() OR org_id IN (SELECT auth_org_ids()));
CREATE POLICY org_sub_admin ON org_subscriptions FOR ALL TO authenticated
  USING (auth_is_super_admin());

-- Branches
CREATE POLICY branches_select ON branches FOR SELECT TO authenticated
  USING (auth_is_super_admin() OR org_id IN (SELECT auth_org_ids()));
CREATE POLICY branches_manage ON branches FOR ALL TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(org_id, ARRAY['owner', 'manager']));

-- Profiles & Memberships
CREATE POLICY profiles_self ON profiles FOR SELECT TO authenticated
  USING (auth_is_super_admin() OR id = auth.uid() OR id IN (
    SELECT m2.user_id FROM memberships m2 WHERE m2.org_id IN (SELECT auth_org_ids())
  ));
CREATE POLICY profiles_update_self ON profiles FOR UPDATE TO authenticated
  USING (id = auth.uid());

CREATE POLICY memberships_select ON memberships FOR SELECT TO authenticated
  USING (auth_is_super_admin() OR org_id IN (SELECT auth_org_ids()));
CREATE POLICY memberships_manage ON memberships FOR ALL TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(org_id, ARRAY['owner', 'manager']));

-- Standard Org+Branch Scoped Policies (Owner, Manager, Front Desk)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'membership_plans', 'members', 'member_subscriptions', 'payments', 'receipts',
    'leads', 'lead_activities', 'trials', 'trainers', 'pt_packages',
    'expense_categories', 'expenses', 'message_templates', 'reminders_rules',
    'message_log', 'tasks', 'audit_log'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY %I_tenant_select ON %I FOR SELECT TO authenticated USING (auth_is_super_admin() OR (org_id IN (SELECT auth_org_ids()) AND branch_id IN (SELECT auth_branch_ids())))',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY %I_tenant_write ON %I FOR ALL TO authenticated USING (auth_is_super_admin() OR (org_id IN (SELECT auth_org_ids()) AND branch_id IN (SELECT auth_branch_ids()) AND auth_has_role(org_id, ARRAY[''owner'', ''manager'', ''front_desk''])))',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Trainer-scoped PT & Commission policies: trainers only see their own PT clients & commissions
CREATE POLICY pt_enrollments_access ON pt_enrollments FOR SELECT TO authenticated
  USING (
    auth_is_super_admin()
    OR (org_id IN (SELECT auth_org_ids()) AND auth_has_role(org_id, ARRAY['owner', 'manager', 'front_desk']))
    OR trainer_id IN (SELECT id FROM trainers WHERE user_id = auth.uid())
  );
CREATE POLICY pt_enrollments_write ON pt_enrollments FOR ALL TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(org_id, ARRAY['owner', 'manager', 'front_desk']));

CREATE POLICY pt_sessions_access ON pt_sessions FOR SELECT TO authenticated
  USING (
    auth_is_super_admin()
    OR (org_id IN (SELECT auth_org_ids()) AND auth_has_role(org_id, ARRAY['owner', 'manager', 'front_desk']))
    OR trainer_id IN (SELECT id FROM trainers WHERE user_id = auth.uid())
  );
CREATE POLICY pt_sessions_write ON pt_sessions FOR ALL TO authenticated
  USING (
    auth_is_super_admin()
    OR auth_has_role(org_id, ARRAY['owner', 'manager', 'front_desk'])
    OR trainer_id IN (SELECT id FROM trainers WHERE user_id = auth.uid())
  );

CREATE POLICY commission_rules_access ON commission_rules FOR SELECT TO authenticated
  USING (
    auth_is_super_admin()
    OR auth_has_role(org_id, ARRAY['owner', 'manager'])
    OR trainer_id IN (SELECT id FROM trainers WHERE user_id = auth.uid())
  );
CREATE POLICY commission_rules_write ON commission_rules FOR ALL TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(org_id, ARRAY['owner', 'manager']));

CREATE POLICY commission_payouts_access ON commission_payouts FOR SELECT TO authenticated
  USING (
    auth_is_super_admin()
    OR auth_has_role(org_id, ARRAY['owner', 'manager'])
    OR trainer_id IN (SELECT id FROM trainers WHERE user_id = auth.uid())
  );
CREATE POLICY commission_payouts_write ON commission_payouts FOR ALL TO authenticated
  USING (auth_is_super_admin() OR auth_has_role(org_id, ARRAY['owner', 'manager']));
