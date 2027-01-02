/**
 * Pasa las cuentas de Clerk a Supabase. Cada persona sigue entrando con el mismo correo y la misma contraseña.
 *
 *   node --env-file=<archivo con las llaves> scripts/traspaso-cuentas.mjs <usuarios.csv>           solo revisa
 *   node --env-file=<archivo con las llaves> scripts/traspaso-cuentas.mjs <usuarios.csv> --crear   crea las que faltan
 *
 * El archivo se descarga del panel de Clerk (Settings, User exports): trae las contraseñas cifradas. Con `--crear` deja
 * a su lado `traspaso.sql`, que cambia en la base el número de cuenta de cada uno, y `traspaso-volver.sql`, que lo
 * deshace. Se puede repetir: no duplica cuentas. Son datos personales: no van en el repositorio.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const [file, flag] = process.argv.slice(2)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!file || !url || !key) {
  console.error('Faltan el archivo de Clerk o las llaves de Supabase.')
  process.exit(1)
}
const { admin } = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth

function readCsv(text) {
  const rows = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += c; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { rows.at(-1).push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]) }
    else cell += c
  }
  rows.at(-1).push(cell)
  const [header, ...body] = rows.filter((row) => row.some(Boolean))
  return body.map((row) => Object.fromEntries(header.map((name, i) => [name.trim(), row[i] ?? ''])))
}

const emails = (text) => text.toLowerCase().split(/[\s,;|]+/).filter((e) => e.includes('@'))
/** Las que Supabase sabe comprobar tal como están. */
const isKnownHash = (hash) => /^\$(2[aby]|argon2id?)\$/.test(hash)

const people = readCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).map((row) => {
  const verified = emails(row.verified_email_addresses ?? '')
  const email = emails(row.primary_email_address ?? '')[0] ?? verified[0]
  return {
    clerkId: row.id,
    email,
    verified: verified.includes(email),
    others: verified.filter((e) => e !== email),
    name: [row.first_name, row.last_name].map((s) => s?.trim()).filter(Boolean).join(' '),
    hash: row.password_digest || null,
  }
})

const existing = []
for (let page = 1; ; page++) {
  const { data, error } = await admin.listUsers({ page, perPage: 1000 })
  if (error) throw error
  existing.push(...data.users)
  if (data.users.length < 1000) break
}
const byClerkId = new Map(existing.map((u) => [u.app_metadata.clerk_id, u]))
const byEmail = new Map(existing.map((u) => [u.email?.toLowerCase(), u]))

const list = (title, items) => { if (items.length) console.log(`\n${title}:\n${items.map((p) => `  ${p.email ?? p.clerkId}`).join('\n')}`) }
const broken = people.filter((p) => !p.email || !/^user_\w+$/.test(p.clerkId))
const ready = people.filter((p) => !broken.includes(p))
console.log(`${people.length} cuentas en el archivo de Clerk, ${ready.filter((p) => byClerkId.has(p.clerkId)).length} ya traspasadas.`)
list('Sin correo: no se pueden traspasar', broken)
list('Entran solo con Google, o pidiendo una contraseña', ready.filter((p) => !p.hash))
list('Su contraseña no se puede traspasar: tendrán que elegir otra', ready.filter((p) => p.hash && !isKnownHash(p.hash)))
list('No confirmaron su correo: se les pedirá un código al entrar', ready.filter((p) => !p.verified))
for (const p of ready.filter((p) => p.others.length)) console.log(`\n${p.email} tiene además ${p.others.join(', ')}: queda solo el primero.`)

if (flag !== '--crear') {
  console.log('\nSolo se revisó. Nada cambió.')
  process.exit(broken.length ? 1 : 0)
}

const pairs = []
const failed = []
for (const p of ready) {
  const known = byClerkId.get(p.clerkId)
  // Alguien que ya entró a la app nueva antes del traspaso: es la misma persona si su correo está confirmado.
  const early = byEmail.get(p.email)
  if (known) pairs.push([p.clerkId, known.id])
  else if (early) {
    if (!p.verified || !early.email_confirmed_at || early.app_metadata.clerk_id) { failed.push(p); continue }
    const { error } = await admin.updateUserById(early.id, { app_metadata: { clerk_id: p.clerkId } })
    if (error) failed.push(p)
    else pairs.push([p.clerkId, early.id])
  } else {
    const { data, error } = await admin.createUser({
      email: p.email,
      email_confirm: p.verified,
      ...(p.hash && isKnownHash(p.hash) && { password_hash: p.hash }),
      user_metadata: p.name ? { display_name: p.name } : {},
      app_metadata: { clerk_id: p.clerkId },
    })
    if (error) { failed.push(p); console.error(`\n${p.email}: ${error.message}`) }
    else pairs.push([p.clerkId, data.user.id])
  }
}
list('No se pudieron traspasar', failed)

/** Cambia un número de cuenta por el otro donde aparezca solo; dentro de la dirección de un archivo se deja igual. */
const sql = (title, rows) => `-- ${title}. ${rows.length} cuentas.
-- Se hace entero o no se hace. Se puede repetir. Muestra al final qué cambió.
BEGIN;
CREATE SCHEMA IF NOT EXISTS traspaso;
REVOKE ALL ON SCHEMA traspaso FROM PUBLIC;
CREATE TEMP TABLE cuentas (antes text PRIMARY KEY, ahora text NOT NULL UNIQUE) ON COMMIT DROP;
INSERT INTO cuentas VALUES
${rows.map(([from, to]) => `  ('${from}', '${to}')`).join(',\n')};
CREATE TABLE IF NOT EXISTS traspaso.cuentas (hecho timestamptz DEFAULT now(), antes text, ahora text);
INSERT INTO traspaso.cuentas (antes, ahora) SELECT antes, ahora FROM cuentas;
CREATE TEMP TABLE resumen (tabla text, columna text, filas bigint);

-- Quien entró mientras se hacía el cambio quedó dos veces en su club: vale la primera, que tiene su rol.
DELETE FROM public.user_clubs extra USING public.user_clubs first, cuentas c
WHERE extra.club_id = first.club_id AND extra.id <> first.id
  AND ((extra.user_id = c.antes AND first.user_id = c.ahora) OR (extra.user_id = c.ahora AND first.user_id = c.antes))
  AND (first.created_at, first.id) < (extra.created_at, extra.id);

DO $$
DECLARE col record; n bigint;
BEGIN
  FOR col IN
    SELECT k.table_name, k.column_name FROM information_schema.columns k
    JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE k.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND k.is_generated = 'NEVER'
      AND k.data_type IN ('text', 'character varying')
  LOOP
    EXECUTE format('UPDATE public.%I t SET %I = c.ahora FROM cuentas c WHERE t.%I = c.antes', col.table_name, col.column_name, col.column_name);
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN INSERT INTO resumen VALUES (col.table_name, col.column_name, n); END IF;
  END LOOP;
END $$;
COMMIT;

SELECT tabla, columna, filas FROM resumen ORDER BY 1, 2;
`

const folder = path.dirname(path.resolve(file))
fs.writeFileSync(path.join(folder, 'traspaso.sql'), sql('De Clerk a Supabase', pairs), { mode: 0o600 })
fs.writeFileSync(path.join(folder, 'traspaso-volver.sql'), sql('De vuelta a Clerk', pairs.map(([a, b]) => [b, a])), { mode: 0o600 })
console.log(`\n${pairs.length} cuentas listas en Supabase. Falta correr traspaso.sql.`)
process.exit(failed.length || broken.length ? 1 : 0)
