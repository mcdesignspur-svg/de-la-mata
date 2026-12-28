import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CartProvider } from './cart/CartContext';
import { ProfileProvider } from './auth/ProfileContext';
import { CatalogProvider } from './catalog/CatalogContext';
import { SiteLayout } from './layout/SiteLayout';
import { LandingPage } from './pages/LandingPage';
import { HomePage } from './pages/HomePage';
import { FincaPage } from './pages/FincaPage';
import { CajitaPage } from './pages/CajitaPage';
import { MapaPage } from './pages/MapaPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AgricultoresPage } from './pages/AgricultoresPage';
import { DeckPage } from './pages/DeckPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OnboardingChooser } from './pages/onboarding/OnboardingChooser';
import { OnboardingGate } from './pages/onboarding/OnboardingGate';
import { BonafideOnboarding } from './pages/onboarding/BonafideOnboarding';
import { PatioOnboarding } from './pages/onboarding/PatioOnboarding';
import { ConsumidorOnboarding } from './pages/onboarding/ConsumidorOnboarding';
import { AccountPage } from './pages/account/AccountPage';
import { LoginPage } from './pages/LoginPage';
import { RecuperarPage } from './pages/RecuperarPage';
import { NuevaContrasenaPage } from './pages/NuevaContrasenaPage';
import { AdminPage } from './pages/AdminPage';
import { RouteTitle } from './layout/RouteTitle';

function AppRoutes() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Routes>
        {/* Standalone routes — no SiteLayout */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/deck" element={<DeckPage />} />
        <Route path="/entrar" element={<LoginPage />} />
        <Route path="/recuperar" element={<RecuperarPage />} />
        <Route path="/nueva-contrasena" element={<NuevaContrasenaPage />} />
        <Route path="/onboarding" element={<OnboardingGate><OnboardingChooser /></OnboardingGate>} />
        <Route path="/onboarding/bonafide" element={<OnboardingGate><BonafideOnboarding /></OnboardingGate>} />
        <Route path="/onboarding/patio" element={<OnboardingGate><PatioOnboarding /></OnboardingGate>} />
        <Route path="/onboarding/consumidor" element={<OnboardingGate><ConsumidorOnboarding /></OnboardingGate>} />

        {/* Site routes — wrapped in SiteLayout */}
        <Route element={<SiteLayout />}>
          <Route path="mercado" element={<HomePage />} />
          <Route path="finca/:slug" element={<FincaPage />} />
          <Route path="cajita" element={<CajitaPage />} />
          <Route path="mapa" element={<MapaPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="agricultores" element={<AgricultoresPage />} />
          <Route path="cuenta" element={<AccountPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <CatalogProvider>
          <ProfileProvider>
            <CartProvider>
              <RouteTitle />
              <AppRoutes />
            </CartProvider>
          </ProfileProvider>
        </CatalogProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
