import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BannedScreen } from './components/BannedScreen';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { RoleSelection } from './pages/RoleSelection';
import { Category } from './pages/Category';
import { Trending } from './pages/Trending';
import { Profile } from './pages/Profile';
import { ComicDetail } from './pages/ComicDetail';
import { ReadingMode } from './pages/ReadingMode';
import { AddComic } from './pages/AddComic';
import { Admin } from './pages/Admin';
import { CommunityList } from './pages/CommunityList';
import { CommunityDetail } from './pages/CommunityDetail';
import { WalletPage } from './pages/WalletPage';
import { CreatorProfile } from './pages/CreatorProfile';

/**
 * Rute ramah Guest/Prototipe: dapat diakses tanpa login/izin khusus (syarat pengujian
 * usability & Fallback State F02), namun tetap memblokir akun banned dan mengarahkan
 * pengguna baru yang belum memilih peran.
 */
const ReaderRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return null;
  }

  if (user?.isBanned) {
    return <BannedScreen />;
  }

  if (user && !user.role && location.pathname !== '/role-selection') {
    return <Navigate to="/role-selection" replace />;
  }

  return <>{children}</>;
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Selagi sesi Supabase belum siap, jangan putuskan arah dulu.
  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Akun yang diblokir admin tidak boleh mengakses rute manapun (S1).
  if (user.isBanned) {
    return <BannedScreen />;
  }

  if (user && !user.role && location.pathname !== '/role-selection') {
    return <Navigate to="/role-selection" replace />;
  }

  return <>{children}</>;
};

/** Rute khusus admin — selain isBanned/role, harus is_admin. */
const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.isBanned) return <BannedScreen />;
  if (!user.isAdmin) return <Navigate to="/profile" replace />;

  return <>{children}</>;
};

const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (user && user.role) {
    return <Navigate to="/" replace />;
  }
  if (user && !user.role) {
    return <Navigate to="/role-selection" replace />;
  }

  return <>{children}</>;
};

function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />

      {/* Semi-Protected (Needs user but not necessarily role) */}
      <Route path="/role-selection" element={
        <ProtectedRoute>
          <RoleSelection />
        </ProtectedRoute>
      } />

      {/* Reader & Prototype Routes — dapat diakses partisipan Guest tanpa login/izin khusus */}
      <Route path="/" element={<ReaderRoute><ErrorBoundary sectionName="beranda"><Home /></ErrorBoundary></ReaderRoute>} />
      <Route path="/category" element={<ReaderRoute><ErrorBoundary sectionName="kategori"><Category /></ErrorBoundary></ReaderRoute>} />
      <Route path="/trending" element={<ReaderRoute><ErrorBoundary sectionName="trending"><Trending /></ErrorBoundary></ReaderRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ErrorBoundary sectionName="profil"><Profile /></ErrorBoundary></ProtectedRoute>} />
      <Route path="/add-comic" element={<ProtectedRoute><ErrorBoundary sectionName="tambah komik"><AddComic /></ErrorBoundary></ProtectedRoute>} />
      <Route path="/comic/:id" element={<ReaderRoute><ErrorBoundary sectionName="detail komik"><ComicDetail /></ErrorBoundary></ReaderRoute>} />
      <Route path="/read/:id/:episode" element={<ReaderRoute><ErrorBoundary sectionName="mode baca"><ReadingMode /></ErrorBoundary></ReaderRoute>} />
      <Route path="/admin" element={<AdminRoute><ErrorBoundary sectionName="admin"><Admin /></ErrorBoundary></AdminRoute>} />
      <Route path="/community" element={<ReaderRoute><ErrorBoundary sectionName="komunitas"><CommunityList /></ErrorBoundary></ReaderRoute>} />
      <Route path="/community/:id" element={<ReaderRoute><ErrorBoundary sectionName="detail komunitas"><CommunityDetail /></ErrorBoundary></ReaderRoute>} />
      <Route path="/wallet" element={<ProtectedRoute><ErrorBoundary sectionName="dompet koin"><WalletPage /></ErrorBoundary></ProtectedRoute>} />
      <Route path="/creator/:authorId" element={<ReaderRoute><ErrorBoundary sectionName="profil kreator"><CreatorProfile /></ErrorBoundary></ReaderRoute>} />
    </Routes>
  );
}

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
