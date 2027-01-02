-- La app llega a la base solo desde el servidor, con la llave de servicio, que no pasa por estas reglas. Las llaves de
-- `anon` y `authenticated` no necesitan ver ni cambiar nada: tres tablas (gastos, planes de ApexLeap y administradores
-- generales) estaban abiertas para quien tuviera la llave pública.
--
-- Hace falta al usar las cuentas de Supabase: las reglas antiguas dejan cambiar todo lo del club a cualquiera de sus
-- miembros, alumnos incluidos, y desde ahora cada uno tiene un permiso que ellas reconocen.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
