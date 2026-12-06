import { createContext, useContext, useRef, useState, type PropsWithChildren } from 'react';
import { createSprintPreview, type SprintProject, type JoinRequest } from './sprintModel';

type State = { projects: SprintProject[]; requests: JoinRequest[] };
type Context = State & { update: (change: (state: State) => State) => void; reset: () => void };
const PreviewContext = createContext<Context | null>(null);
export function TeacherPreviewProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>(() => __DEV__ ? createSprintPreview() : { projects: [], requests: [] });
  const current = useRef(state);
  function update(change: (state: State) => State) { if (!__DEV__) throw new Error('Preview disponível apenas em desenvolvimento.'); const next = change(current.current); current.current = next; setState(next); }
  return <PreviewContext.Provider value={{ ...state, update, reset: () => { const next = __DEV__ ? createSprintPreview() : { projects: [], requests: [] }; current.current = next; setState(next); } }}>{children}</PreviewContext.Provider>;
}
export function useTeacherPreview() { const context = useContext(PreviewContext); if (!context) throw new Error('TeacherPreviewProvider is missing'); return context; }
