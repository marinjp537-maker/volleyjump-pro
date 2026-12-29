-- Esquema SQL aplicado en Supabase (Proyecto: volleyjump-pro / marinjp537-maker's Academia)
-- Migraciones: create_volleyjump_tables + enable_auth_owner_rls

CREATE TABLE IF NOT EXISTS public.players (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  number text NOT NULL DEFAULT '',
  position text NOT NULL DEFAULT 'Punta',
  height_cm numeric,
  standing_reach_cm numeric,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.jump_records (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  date date NOT NULL,
  category text NOT NULL CHECK (category IN ('sj', 'cmj_spike', 'bloqueo')),
  jump_type text NOT NULL CHECK (jump_type IN ('ataque', 'bloqueo')),
  best_cm numeric NOT NULL CHECK (best_cm > 0),
  standing_reach_cm numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_players_user_id ON public.players(user_id);
CREATE INDEX IF NOT EXISTS idx_jump_records_user_id ON public.jump_records(user_id);
CREATE INDEX IF NOT EXISTS idx_jump_records_player_date ON public.jump_records(player_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_jump_records_category ON public.jump_records(category);
CREATE INDEX IF NOT EXISTS idx_jump_records_jump_type ON public.jump_records(jump_type);

-- Solo usuarios autenticados pueden acceder a la Data API (anon bloqueado)
REVOKE ALL ON TABLE public.players FROM anon;
REVOKE ALL ON TABLE public.jump_records FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.players TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.jump_records TO authenticated;

-- Activar Row Level Security (RLS)
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jump_records ENABLE ROW LEVEL SECURITY;

-- Políticas estrictas por propietario (auth.uid())
CREATE POLICY "owner_select_players" ON public.players
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "owner_insert_players" ON public.players
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "owner_update_players" ON public.players
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "owner_delete_players" ON public.players
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE POLICY "owner_select_jump_records" ON public.jump_records
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "owner_insert_jump_records" ON public.jump_records
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.players p
      WHERE p.id = player_id AND p.user_id = (select auth.uid())
    )
  );
CREATE POLICY "owner_update_jump_records" ON public.jump_records
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.players p
      WHERE p.id = player_id AND p.user_id = (select auth.uid())
    )
  );
CREATE POLICY "owner_delete_jump_records" ON public.jump_records
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
