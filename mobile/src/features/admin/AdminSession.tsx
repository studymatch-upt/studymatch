import { createContext, useContext, useState, type PropsWithChildren } from 'react';

type Session = { email: string; name: string };
type Context = { session: Session | null; startPreview: (email: string) => void; endSession: () => void };
const AdminSession = createContext<Context | null>(null);
export function AdminSessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  return <AdminSession.Provider value={{ session, startPreview: (email) => { if (__DEV__) setSession({ email: email.trim().toLowerCase(), name: 'Administrador de demonstração' }); }, endSession: () => setSession(null) }}>{children}</AdminSession.Provider>;
}
export function useAdminSession() { const context = useContext(AdminSession); if (!context) throw new Error('AdminSessionProvider is missing'); return context; }
