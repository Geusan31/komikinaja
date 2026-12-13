-- 0007_comic_pdf.sql
-- Lampiran PDF (opsional) per karya komik author.
-- Kolom nullable; null = tanpa lampiran. RLS "Authors update own comics"
-- (migrasi 0003) sudah mengizinkan pemilik memperbarui barisnya.

alter table public.comics
  add column if not exists pdf_path text,
  add column if not exists pdf_filename text;

comment on column public.comics.pdf_path is
  'Path berkas PDF di bucket Storage komikinaja-media (<uid>/pdfs/...), opsional.';
comment on column public.comics.pdf_filename is
  'Nama asli berkas PDF untuk ditampilkan & unduh.';

