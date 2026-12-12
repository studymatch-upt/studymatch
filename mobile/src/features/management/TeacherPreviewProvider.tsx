import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useAdmin } from '../admin/AdminProvider';
import type { SprintProject, JoinRequest } from './sprintModel';
import { loadPreparedProject } from './demoIntegration';
import { fatimaId } from './rolePreview';
import { adminError } from '../admin/adminApi';

type State = { projects: SprintProject[]; requests: JoinRequest[] };
type Context = State & {
  update: (change: (state: State) => State) => void;
  officialError: string; officialLoading: boolean; reloadOfficial: () => void;
};
const PreviewContext = createContext<Context | null>(null);

export function TeacherPreviewProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>({ projects: [], requests: [] });
  const current = useRef(state);
  const { preview, demoTeacherLoading, demoTeacherError, reloadDemoStudents } = useAdmin();
  const teacherId = preview.users.find(({ id }) => id === fatimaId)?.officialId;
  const [attempt, setAttempt] = useState(0);
  const [loadResult, setLoadResult] = useState({ key: '', error: '' });
  const requestKey = JSON.stringify([teacherId, attempt]);

  function update(change: (state: State) => State) {
    if (!__DEV__) throw new Error('Demonstração disponível apenas em desenvolvimento.');
    const next = change(current.current);
    current.current = next;
    setState(next);
  }

  useEffect(() => {
    if (!__DEV__ || !teacherId) return;
    let active = true;
    void loadPreparedProject(teacherId).then((project) => {
      if (!active) return;
      update((previous) => previous.projects.some(({ id }) => id === project.id) ? previous : ({
        ...previous,
        projects: [...previous.projects, project],
      }));
      setLoadResult({ key: requestKey, error: '' });
    }).catch((cause) => {
      if (active) setLoadResult({ key: requestKey, error: adminError(cause) });
    });
    return () => { active = false; };
  }, [teacherId, requestKey]);

  return <PreviewContext.Provider value={{ ...state, update,
    officialError: teacherId ? (loadResult.key === requestKey ? loadResult.error : '') : demoTeacherError,
    officialLoading: demoTeacherLoading || (!!teacherId && loadResult.key !== requestKey),
    reloadOfficial: teacherId ? () => setAttempt((value) => value + 1) : reloadDemoStudents }}>{children}</PreviewContext.Provider>;
}

export function useTeacherPreview() {
  const context = useContext(PreviewContext);
  if (!context) throw new Error('TeacherPreviewProvider is missing');
  return context;
}
