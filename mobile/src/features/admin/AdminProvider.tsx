import { createRolePreview } from '../management/rolePreview';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { adminError, listAdminCourseUnits, listAdminStudents, listAdminTeachers } from './adminApi';
import { createAdminPreview, type AdminResource, type AdminUser, type AdminCourseUnit } from './adminModel';

type Preview = ReturnType<typeof createAdminPreview>;
type Resources = { students: AdminResource<AdminUser>; teachers: AdminResource<AdminUser>; units: AdminResource<AdminCourseUnit> };
type Context = Resources & { mode: 'api' | 'demo'; setMode: (mode: 'api' | 'demo') => void; reload: () => void; preview: Preview; updatePreview: (change: (data: Preview) => Preview) => void };
const AdminContext = createContext<Context | null>(null);
const loading = (): Resources => ({ students: { status: 'loading', items: [] }, teachers: { status: 'loading', items: [] }, units: { status: 'loading', items: [] } });
export function AdminProvider({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<'api' | 'demo'>('api');
  const [attempt, setAttempt] = useState(0);
  const [resources, setResources] = useState(loading);
  const [preview, setPreview] = useState<Preview>(() => __DEV__ ? createRolePreview() : { users: [], units: [], assignments: [] });
  const currentPreview = useRef(preview);
  useEffect(() => {
    if (mode !== 'api') return;
    let active = true;
    Promise.allSettled([listAdminStudents(), listAdminTeachers(), listAdminCourseUnits()]).then(([students, teachers, units]) => {
      const resource = <T,>(result: PromiseSettledResult<T[]>): AdminResource<T> => result.status === 'fulfilled' ? { status: 'ready', items: result.value } : { status: 'error', items: [], error: adminError(result.reason) };
      if (active) setResources({ students: resource(students), teachers: resource(teachers), units: resource(units) });
    });
    return () => { active = false; };
  }, [mode, attempt]);
  const shown: Resources = mode === 'demo' ? { students: { status: 'ready', items: preview.users.filter((user) => user.role === 'STUDENT') }, teachers: { status: 'ready', items: preview.users.filter((user) => user.role === 'TEACHER') }, units: { status: 'ready', items: preview.units } } : resources;
  return <AdminContext.Provider value={{ ...shown, mode, preview, updatePreview: (change) => { if (!__DEV__ || mode !== 'demo') throw new Error('Alterações demonstrativas indisponíveis.'); const next = change(currentPreview.current); currentPreview.current = next; setPreview(next); }, setMode: (next) => { if (next === 'demo' && !__DEV__) return; if (next === 'api') setResources(loading()); setMode(next); }, reload: () => { setResources(loading()); setAttempt((value) => value + 1); } }}>{children}</AdminContext.Provider>;
}
export function useAdmin() { const context = useContext(AdminContext); if (!context) throw new Error('AdminProvider is missing'); return context; }
