import { AppText } from '@/components/ui/app-text';
import { useRecordBarInset } from '@/components/ui/screen';
import { useT } from '@/i18n';
import { color, space } from '@/theme';
import { StyleSheet, View } from 'react-native';

/** What the version line shows; null parts are left out. `buildLabel` names a dev build variant. */
export type VersionInfo = {
  version: string | null;
  buildNumber: string | null;
  buildLabel: string | null;
};

type DrawerFooterProps = {
  versionInfo: VersionInfo;
};

/** "Versión 1.0.0 (7) · BENCH", or null without a version. */
function formatVersionLine(prefix: string, { version, buildNumber, buildLabel }: VersionInfo): string | null {
  if (!version) return null;
  const build = buildNumber ? ` (${buildNumber})` : '';
  const label = buildLabel ? ` · ${buildLabel}` : '';
  return `${prefix} ${version}${build}${label}`;
}

/** The drawer's footer with the version line, kept above the floating record bar. */
export function DrawerFooter({ versionInfo }: DrawerFooterProps) {
  const recordBarInset = useRecordBarInset();
  const t = useT();
  const versionLine = formatVersionLine(t.settings.version, versionInfo);
  return (
    <View testID="drawer-footer" style={[styles.footer, { paddingBottom: recordBarInset + space[4] }]}>
      {versionLine && (
        <AppText variant="caption" tone="tertiary">
          {versionLine}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: space[4],
    paddingTop: space[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
  },
});
