import { createRolePreview, fatimaEmail, fatimaId, officialAccountId } from '../management/rolePreview';
import { getDemoStudents, type ApiStudent } from '../student/studentApi';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { adminError, listAdminCourseUnits, listAdminStudents, listAdminTeachers } from './adminApi';
import { createAdminPreview, type AdminResource, type AdminUser, type AdminCourseUnit } from './adminModel';

type Preview = ReturnType<typeof createAdminPreview>;
type Resources = { students: AdminResource<AdminUser>; teachers: AdminResource<AdminUser>; units: AdminResource<AdminCourseUnit> };
type Context = Resources & { mode: 'api' | 'demo'; setMode: (mode: 'api' | 'demo') => void; reload: () => void; preview: Preview; updatePreview: (change: (data: Preview) => Preview) => void; demoStudents: AdminResource<ApiStudent>; demoTeacherLoading: boolean; demoTeacherError: string; reloadDemoStudents: () => void };
const AdminContext = createContext<Context | null>(null);
const loading = (): Resources => ({ students: { status: 'loading', items: [] }, teachers: { status: 'loading', items: [] }, units: { status: 'loading', items: [] } });
export function AdminProvider({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<'api' | 'demo'>('api');
  const [attempt, setAttempt] = useState(0);
  const [resources, setResources] = useState(loading);
  const [preview, setPreview] = useState<Preview>(() => __DEV__ ? createRolePreview() : { users: [], units: [], assignments: [] });
  const currentPreview = useRef(preview);
  const [demoAttempt, setDemoAttempt] = useState(0);
  const [demoStudents, setDemoStudents] = useState<AdminResource<ApiStudent>>({ status: 'loading', items: [] });
  const [demoTeacher, setDemoTeacher] = useState({ loading: __DEV__, error: '' });
  const imported = useRef(new Set<string>());
  useEffect(() => {
    if (!__DEV__) return;
    let active = true;
    void getDemoStudents().then((items) => {
      if (!active) return;
      const users = items.flatMap((student): AdminUser[] => {
        const id = officialAccountId(student.id);
        if (imported.current.has(id)) return [];
        imported.current.add(id);
        return [{ ...student, id, officialId: String(student.id), role: 'STUDENT', degree: 'Engenharia Informática' }];
      });
      const next = { ...currentPreview.current, users: [...currentPreview.current.users, ...users] };
      currentPreview.current = next;
      setPreview(next);
      setDemoStudents({ status: 'ready', items });
    }).catch((cause) => { if (active) setDemoStudents({ status: 'error', items: [], error: adminError(cause) }); });
    void listAdminTeachers().then((items) => {
      if (!active) return;
      const teacher = items.find(({ email }) => email === fatimaEmail);
      if (!teacher) throw new Error('A conta da professora Fátima não está disponível.');
      const next = { ...currentPreview.current, users: currentPreview.current.users.map((user) =>
        user.id === fatimaId ? { ...user, officialId: teacher.id } : user) };
      currentPreview.current = next;
      setPreview(next);
      setDemoTeacher({ loading: false, error: '' });
    }).catch((cause) => { if (active) setDemoTeacher({ loading: false, error: adminError(cause) }); });
    return () => { active = false; };
  }, [demoAttempt]);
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
  const selectable = demoStudents.items.filter((student) => preview.users.some((user) => user.id === officialAccountId(student.id)));
  return <AdminContext.Provider value={{ ...shown, mode, preview, demoStudents: { ...demoStudents, items: selectable },
    demoTeacherLoading: demoTeacher.loading, demoTeacherError: demoTeacher.error,
    reloadDemoStudents: () => { setDemoTeacher({ loading: true, error: '' }); setDemoStudents({ status: 'loading', items: [] }); setDemoAttempt((value) => value + 1); },
    updatePreview: (change) => { if (!__DEV__ || mode !== 'demo') throw new Error('Alterações demonstrativas indisponíveis.'); const next = change(currentPreview.current); currentPreview.current = next; setPreview(next); }, setMode: (next) => { if (next === 'demo' && !__DEV__) return; if (next === 'api') setResources(loading()); setMode(next); }, reload: () => { setResources(loading()); setAttempt((value) => value + 1); } }}>{children}</AdminContext.Provider>;
}
export function useAdmin() { const context = useContext(AdminContext); if (!context) throw new Error('AdminProvider is missing'); return context; }
