-- Vidéos montées à partir des clips de l'utilisateur, sans moteur IA.
alter table public.projects drop constraint projects_engine_check;
alter table public.projects add constraint projects_engine_check check (engine in ('studio', 'natif', 'sandbox', 'clips'));
-- Vrai par défaut : la mention « générée par IA » ne s'enlève que pour des images déclarées réelles.
alter table public.projects add column ai_content boolean not null default true;
alter table public.scenes add column source_path text;
-- Date à laquelle l'utilisateur a déclaré avoir les droits et l'accord des personnes filmées.
alter table public.scenes add column source_attested_at timestamptz;
