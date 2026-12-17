# SONORA

SONORA is a browser-based music player. Local audio files remain on the device; the optional Jamendo catalog is restricted to playable tracks licensed CC BY or CC BY-SA. User accounts and account-scoped library sync require Supabase.

## Configure services

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_JAMENDO_CLIENT_ID`. The Supabase publishable/anon key and Jamendo client ID are browser credentials; never put a Supabase service-role key in a `VITE_` variable.
2. Create a Supabase project, then run `supabase/schema.sql` in its SQL editor. Enable email authentication and set the site's allowed redirect URLs for password reset.
3. Register an application in the Jamendo developer portal and use its client ID for `VITE_JAMENDO_CLIENT_ID`.
4. Restart Vite after changing `.env` with `npm run dev`.

The client filters Jamendo results to HTTPS streams with CC BY or CC BY-SA licenses and shows the license link on track cards. Jamendo does not provide reliable language metadata for every result, so unknown languages are identified as `Unknown` rather than inferred. Music availability and track count depend on the provider API and credentials.

## Administrator access

Sign up through the app first. Promote the intended account from the Supabase SQL editor using its exact email:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@example.com';
```

The admin UI manages curated catalog tracks and account roles. Row-level security in the SQL schema is authoritative; hiding admin controls in the browser is not the security boundary.
