-- 0008_chapter_pdf.sql
-- Lampiran PDF otomatis per chapter (dari gambar halaman, digenerate di klien).
-- Kolom nullable; null = belum ada PDF chapter.
-- Membersihkan kolom PDF level komik dari 0007 (tidak terpakai lagi).

alter table public.chapters
  add column if not exists pdf_path text,
  add column if not exists pdf_filename text;

-- Bersihkan kolom PDF level komik (0007) — tidak terpakai setelah redesign.
alter table public.comics
  drop column if exists pdf_path,
  drop column if exists pdf_filename;

comment on column public.chapters.pdf_path is
  'Path berkas PDF chapter di bucket Storage komikinaja-media (<uid>/pdfs/...), opsional, digenerate dari gambar halaman.';
comment on column public.chapters.pdf_filename is
  'Nama berkas PDF chapter untuk ditampilkan & unduh.';
