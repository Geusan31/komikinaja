import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { Button } from '../components/Button';

export const NotFound: React.FC = () => {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full text-center flex flex-col items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
            <Compass size={40} className="text-primary" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold tracking-widest text-primary uppercase">404</p>
          <h1 className="text-3xl font-bold font-heading text-ink">Halaman tidak ditemukan</h1>
          <p className="text-ink-muted leading-relaxed">
            Link yang kamu buka tidak ada atau sudah dipindahkan. Coba kembali ke beranda atau jelajahi kategori komik.
          </p>
          <div className="flex flex-wrap gap-3 justify-center mt-2">
            <Link to="/">
              <Button>Ke Beranda</Button>
            </Link>
            <Link to="/category">
              <Button variant="outline">Jelajahi Kategori</Button>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};
