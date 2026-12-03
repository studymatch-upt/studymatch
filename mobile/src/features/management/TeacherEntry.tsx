import { useState } from 'react';
import { AppSelect } from '@/components/AppSelect';
import { AppButton } from '@/components/AppButton';
import { useAdmin } from '../admin/AdminProvider';
import { useManagement } from './ManagementProvider';
export function TeacherEntry() {
  const { preview } = useAdmin(); const { startSession } = useManagement(); const [id, setId] = useState('');
  return <><AppSelect label="Professor da demonstração partilhada" value={id} onChange={setId} options={preview.users.filter((user) => user.role === 'TEACHER').map((user) => ({ value: user.id, label: user.name }))} /><AppButton title="Explorar Professor · demo" disabled={!id} variant="secondary" onPress={() => startSession('professor', '', undefined, id)} /></>;
}
