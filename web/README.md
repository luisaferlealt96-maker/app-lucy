# App Lucy — web

App familiar de salud (citas, medicamentos, exámenes y autorizaciones EPS). Next.js 16 + Supabase.

## Correr en local

1. Instala dependencias: `npm ci`
2. Crea `web/.env.local` (no se sube a Git) con estas variables:

| Variable | Para qué sirve | Dónde sale |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Dirección del proyecto Supabase | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública (la usa el navegador) | Supabase → Project Settings → API |
| `SUPABASE_SECRET_KEY` | Clave secreta, **solo servidor** (invitar/eliminar miembros) | Supabase → Project Settings → API |
| `CRON_SECRET` | Protege la ruta `/api/cron/notificar` | La defines tú |

Nunca pegues la clave secreta en el chat ni la uses con el prefijo `NEXT_PUBLIC_`.

3. Arranca: `npm run dev` (desarrollo) o `npm run serve` (build + servidor en el puerto 3001).

Sin el `.env.local` la pantalla de login se ve, pero no se puede iniciar sesión ni ver datos.

## Revisiones antes de subir cambios

```
npx tsc --noEmit
npx eslint .
npm run build
```
