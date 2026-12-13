import { DrawerContent } from '@/components/ui/drawer-content';
import { PrivacyHeaderActions } from '@/components/ui/privacy-controls';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useMaskSetting } from '@/hooks/use-mask-setting';
import { useT } from '@/i18n';
import { getVersionInfo } from '@/utils/app-version';
import { color, type } from '@/theme';
import { Drawer } from 'expo-router/drawer';

export default function DrawerLayout() {
  const t = useT();
  const { language, setLanguage } = useLanguageSetting();
  const { masked, setMasked } = useMaskSetting();
  const versionInfo = getVersionInfo();

  return (
    <Drawer
      drawerContent={(props) => (
        <DrawerContent {...props} language={language} onLanguageChange={setLanguage} versionInfo={versionInfo} />
      )}
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: color.surface.default },
        headerTintColor: color.text.primary,
        headerTitleStyle: type.heading,
        headerRight: () => <PrivacyHeaderActions masked={masked} onChange={setMasked} />,
        drawerActiveTintColor: color.text.accent,
        drawerActiveBackgroundColor: color.status.success.surface,
        drawerInactiveTintColor: color.text.secondary,
        drawerLabelStyle: type.label,
        drawerStyle: { backgroundColor: color.surface.default },
        overlayColor: color.scrim,
      }}
    >
      <Drawer.Screen name="index" options={{ title: t.screens.home }} />
      <Drawer.Screen name="balance" options={{ title: t.screens.balance }} />
      {/* Hidden until income can be recorded. */}
      <Drawer.Screen name="ingresos" options={{ title: t.screens.income, drawerItemStyle: { display: 'none' } }} />
      <Drawer.Screen name="gastos" options={{ title: t.screens.movements }} />
      <Drawer.Screen name="compras-planeadas" options={{ title: t.screens.plannedPurchases }} />
      <Drawer.Screen name="gastos-recurrentes" options={{ title: t.screens.recurringExpenses }} />
      <Drawer.Screen name="ahorros" options={{ title: t.screens.savings }} />
    </Drawer>
  );
}
