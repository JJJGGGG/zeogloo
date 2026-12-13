import { MovementFormScreen } from '@/features/movements';
import { useRouter } from 'expo-router';

export default function MovementFormModal() {
  const router = useRouter();
  return <MovementFormScreen onDone={() => router.back()} />;
}
