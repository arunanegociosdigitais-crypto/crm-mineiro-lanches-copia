CREATE TABLE public.crm_members (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.crm_members TO service_role;
ALTER TABLE public.crm_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_crm_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.crm_members m
    WHERE lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  ) AND EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
  )
$$;
REVOKE ALL ON FUNCTION public.is_crm_member() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_crm_member() TO authenticated;

CREATE TABLE public.crm_state (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL DEFAULT 0,
  saved_at timestamptz NOT NULL DEFAULT now(),
  saved_by uuid,
  state jsonb NOT NULL
);
GRANT SELECT ON public.crm_state TO authenticated;
GRANT ALL ON public.crm_state TO service_role;
ALTER TABLE public.crm_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read CRM state" ON public.crm_state FOR SELECT TO authenticated USING (public.is_crm_member());

CREATE TABLE public.crm_backup (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.crm_backup TO authenticated;
GRANT ALL ON public.crm_backup TO service_role;
ALTER TABLE public.crm_backup ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read backup" ON public.crm_backup FOR SELECT TO authenticated USING (public.is_crm_member());

CREATE OR REPLACE FUNCTION public.save_crm_state(expected_revision integer, new_state jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  current_rev integer;
  saved timestamptz := now();
BEGIN
  IF NOT public.is_crm_member() THEN
    RETURN jsonb_build_object('status', 401, 'error', 'Sessão expirada.');
  END IF;
  IF new_state IS NULL OR (new_state ->> 'version') IS DISTINCT FROM '1'
     OR jsonb_typeof(new_state -> 'orders') <> 'array' OR jsonb_typeof(new_state -> 'products') <> 'array' THEN
    RETURN jsonb_build_object('status', 400, 'error', 'Os dados do Consumer estão incompletos.');
  END IF;
  SELECT revision INTO current_rev FROM public.crm_state WHERE id = 1 FOR UPDATE;
  IF coalesce(current_rev, 0) <> expected_revision THEN
    RETURN jsonb_build_object('status', 409, 'error', 'Os dados foram alterados em outra sessão. Atualize a tela antes de salvar novamente.', 'revision', coalesce(current_rev, 0));
  END IF;
  INSERT INTO public.crm_state (id, revision, saved_at, saved_by, state)
  VALUES (1, expected_revision + 1, saved, auth.uid(), new_state)
  ON CONFLICT (id) DO UPDATE SET revision = excluded.revision, saved_at = excluded.saved_at, saved_by = excluded.saved_by, state = excluded.state;
  RETURN jsonb_build_object('status', 200, 'ok', true, 'revision', expected_revision + 1, 'savedAt', saved);
END;
$$;
REVOKE ALL ON FUNCTION public.save_crm_state(integer, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_crm_state(integer, jsonb) TO authenticated;