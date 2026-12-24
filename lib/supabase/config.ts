// Supabase connection config. The URL and anon key are safe to ship to the
// browser (the anon key is protected by Row Level Security). Env vars override.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  "https://rrsvshbxthqwiaszmzxd.supabase.co";

export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyc3ZzaGJ4dGhxd2lhc3ptenhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NjgwOTEsImV4cCI6MjExMzM0NDA5MX0.syFaJ5hteiJfZGG2dywCAOpulpcTAT6a9Pt5Fx8bz0c";
