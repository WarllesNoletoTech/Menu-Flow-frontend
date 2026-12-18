import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '../components/AuthProvider';
import { PwaInstallPrompt } from '../components/pwa/PwaInstallPrompt';
import { PwaInstallProvider } from '../components/pwa/PwaInstallContext';
import { ViewportObserver } from '../components/pwa/ViewportObserver';
import { PwaRegister } from '../components/pwa/PwaRegister';
import '@fontsource-variable/inter';
import '@fontsource-variable/montserrat';
import './globals.css';
import './visual-polish.css';
import './premium-system.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://menuflowapps.com'),
  title: { default: 'Menu Flow | Seu negócio em movimento', template: '%s | Menu Flow' },
  description: 'Cardápio digital, pedidos, atendimento e gestão em uma plataforma para o seu negócio.',
  applicationName: 'Menu Flow',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', type: 'image/x-icon' },
      { url: '/assets/branding/menu-flow-icon-192.png', type: 'image/png', sizes: '192x192' }
    ],
    apple: '/assets/branding/apple-touch-icon.png'
  },
  openGraph: {
    siteName: 'Menu Flow', locale: 'pt_BR', type: 'website',
    title: 'Menu Flow | Seu negócio em movimento',
    description: 'Venda mais. Gerencie melhor. Automatize tudo.',
    images: [{ url: '/assets/branding/menu-flow-social.png', width: 1640, height: 624, alt: 'Menu Flow — Seu negócio em movimento' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Menu Flow',
    statusBarStyle: 'default'
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0F141A'
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <PwaInstallProvider>
          <AuthProvider>
            <PwaInstallPrompt />
            {children}
            <PwaRegister />
            <ViewportObserver />
          </AuthProvider>
        </PwaInstallProvider>
      </body>
    </html>
  );
}
