-- Moteur « images » : une image Nano Banana par scène, animée et doublée gratuitement par Realvia.
alter table public.projects drop constraint projects_engine_check;
alter table public.projects add constraint projects_engine_check check (engine in ('images', 'studio', 'natif', 'sandbox', 'clips'));
