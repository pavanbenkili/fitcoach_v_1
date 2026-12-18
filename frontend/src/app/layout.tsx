import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/figtree';
import '@fontsource-variable/bricolage-grotesque';
import './globals.css';
import { AuthProvider } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'FitCoach',
  description: 'A workout plan built around your equipment, with a coach that tracks every set.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EDF1F2' },
    { media: '(prefers-color-scheme: dark)', color: '#12191D' },
  ],
};

// Local theme first (no flash). After login, AuthProvider applies the DB preference.
const themeScript = `(function(){try{var t=localStorage.getItem('fitcoach_theme')||'';var mode='light',palette='lagoon',font='sport';if(t==='dark'||t==='light'){mode=t;}else if(t.indexOf(':')>-1){var p=t.split(':');mode=p[0]==='dark'?'dark':'light';if(p[1])palette=p[1];if(p[2])font=p[2];}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){mode='dark';}var r=document.documentElement;r.setAttribute('data-theme',mode);r.setAttribute('data-palette',palette);r.setAttribute('data-font',font);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
