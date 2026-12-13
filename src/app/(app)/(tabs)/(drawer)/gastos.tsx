import { Screen } from '@/components/ui/screen';
import { AddMovementButton, MovementsView } from '@/features/movements';
import { space } from '@/theme';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

export default function Gastos() {
  const router = useRouter();
  return (
    <Screen padded={false} withTabBar={false}>
      <View style={styles.actions}>
        <AddMovementButton onPress={() => router.push('/movement-form-modal')} />
      </View>
      <MovementsView />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { paddingHorizontal: space[4], paddingVertical: space[2] },
});
