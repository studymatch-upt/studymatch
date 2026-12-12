import { createContext, useContext, useState, type PropsWithChildren } from 'react';
import { useAdmin } from '../admin/AdminProvider';
import { competencies } from '../student/questionnaire';
import { makeWeights, type ManagementData } from './model';

type Session = { id: string; name: string; email: string; role: 'professor'; officialId?: string; teacherDetails?: { department: string; units: { id: string; name: string }[] } };
type ManagementContextValue = { session: Session | null; startSession: (role: 'professor', email: string, name?: string, id?: string) => void; endSession: () => void; ready: boolean; storageError: null; data: ManagementData };
const Context = createContext<ManagementContextValue | null>(null);
export function ManagementProvider({ children }: PropsWithChildren) {
  const { preview, setMode } = useAdmin();
  const [session, setSession] = useState<Session | null>(null);
  const data: ManagementData = { users: preview.users.map((user) => ({ ...user, role: user.role === 'TEACHER' ? 'professor' : user.role === 'ADMIN' ? 'administrador' : 'aluno', active: true, degreeId: '', unitIds: user.role === 'TEACHER' ? preview.assignments.filter((a) => a.teacherId === user.id).map((a) => a.unitId) : preview.units.map((unit) => unit.id), scores: user.role === 'STUDENT' && !user.officialId ? makeWeights(competencies.map((_, axis) => 35 + ((Number(user.id.split('-').at(-1)) || 0) * 17 + axis * 23) % 61)) : null })), units: preview.units.map((unit) => ({ ...unit, year: unit.curricularYear, degreeId: '', weights: makeWeights([0, 0, 0, 0, 0, 0]) })), degrees: [], competencies: competencies.map(({ key, title, description }) => ({ key, title, description })) };
  // Identity and associations are projections of the same preview used by Admin.
  const teacher = preview.users.find((user) => user.id === session?.id && user.role === 'TEACHER');
  const shown = session && teacher ? { ...session, name: teacher.name, email: teacher.email, officialId: teacher.officialId, teacherDetails: { department: teacher.degree ?? '', units: preview.units.filter((unit) => preview.assignments.some((a) => a.teacherId === teacher.id && a.unitId === unit.id)) } } : null;
  return <Context.Provider value={{ session: shown, data, ready: true, storageError: null, startSession: (_role, email, _name, id) => { if (!__DEV__) return; const teacher = preview.users.find((user) => user.role === 'TEACHER' && (id ? user.id === id : user.email === email.trim().toLowerCase())); if (teacher) { setMode('demo'); setSession({ id: teacher.id, name: teacher.name, email: teacher.email, role: 'professor' }); } }, endSession: () => setSession(null) }}>{children}</Context.Provider>;
}
export function useManagement() { const value = useContext(Context); if (!value) throw new Error('ManagementProvider missing'); return value; }
