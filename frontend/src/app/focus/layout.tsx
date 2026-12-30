import { RequireAuth } from '@/components/RequireAuth';

/** Outside the app shell on purpose: no menus or banners, only the user being trained. */
export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
