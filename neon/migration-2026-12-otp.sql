-- =============================================================================
-- Password reset OTPs (email / mobile) — safe to re-run (idempotent)
-- Run in Neon SQL Editor if you prefer to pre-create the table; the API also
-- creates it lazily on the first OTP request (CREATE TABLE IF NOT EXISTS).
-- =============================================================================

create table if not exists public.password_reset_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  destination text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_otps_user_idx
  on public.password_reset_otps (user_id, created_at desc);
