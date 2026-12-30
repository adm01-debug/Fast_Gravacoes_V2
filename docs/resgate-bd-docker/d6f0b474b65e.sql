-- Resgatado de volume Docker orfao (esquema d6f0b474b65e); NAO e migration.
-- Itens: FUNCTION:_t305_slow, TRIGGER:t305_slow_del, TABLE:t305_slow
-- Bancos de origem (exemplos): d96baf60fe33/d305 (+0)

CREATE FUNCTION public._t305_slow() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN PERFORM pg_sleep(3); RETURN OLD; END $$;
CREATE TABLE public.t305_slow (
    id integer NOT NULL,
    job_id uuid
);
ALTER SEQUENCE public.t305_slow_id_seq OWNED BY public.t305_slow.id;
ALTER TABLE ONLY public.t305_slow ALTER COLUMN id SET DEFAULT nextval('public.t305_slow_id_seq'::regclass);
ALTER TABLE ONLY public.t305_slow
    ADD CONSTRAINT t305_slow_pkey PRIMARY KEY (id);
CREATE TRIGGER t305_slow_del BEFORE DELETE ON public.t305_slow FOR EACH ROW EXECUTE FUNCTION public._t305_slow();
ALTER TABLE ONLY public.t305_slow
    ADD CONSTRAINT t305_slow_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;
