import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/figtree';
import '@fontsource-variable/bricolage-grotesque';
import './globals.css';
import { PowerSaveProvider } from '@/components/PowerSave';
import { ApiLoader } from '@/components/ApiLoader';
import { AuthProvider } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'FitCoach',
  description: 'A workout plan built around your equipment, with a coach that tracks every set.',
  applicationName: 'FitCoach',
  appleWebApp: { capable: true, title: 'FitCoach', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false, email: false, address: false },
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F1F4ED' },
    { media: '(prefers-color-scheme: dark)', color: '#111713' },
  ],
};

// Local theme first (no flash). After login, AuthProvider applies the DB preference.
const themeScript = `(function(){try{if(localStorage.getItem('fitcoach_power_save')==='1'){document.documentElement.setAttribute('data-power','save');}var t=localStorage.getItem('fitcoach_theme')||'';var mode='dark',palette='slate',font='sport';if(t==='dark'||t==='light'){mode=t;}else if(t.indexOf(':')>-1){var p=t.split(':');mode=p[0]==='dark'?'dark':'light';if(p[1])palette=p[1];if(p[2])font=p[2];}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){mode='dark';}var r=document.documentElement;r.setAttribute('data-theme',mode);r.setAttribute('data-palette',palette);r.setAttribute('data-font',font);document.addEventListener('DOMContentLoaded',function(){var bg=getComputedStyle(r).getPropertyValue('--bg').trim();if(!bg)return;var c='rgb('+bg.split(/\\s+/).join(',')+')';document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.removeAttribute('media');m.content=c;});});}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <PowerSaveProvider>
          <AuthProvider>{children}<ApiLoader /></AuthProvider>
        </PowerSaveProvider>
      </body>
    </html>
  );
}
