import { DrawerFooter, type VersionInfo } from '@/components/ui/drawer-footer';
import { DrawerContentComponentProps, DrawerContentScrollView, DrawerItemList } from 'expo-router/drawer';
import { StyleSheet, View } from 'react-native';

type DrawerContentProps = DrawerContentComponentProps & {
  versionInfo: VersionInfo;
};

/** The drawer: the screen links and the footer with the version line. */
export function DrawerContent({ versionInfo, ...props }: DrawerContentProps) {
  return (
    <View style={styles.root}>
      <DrawerContentScrollView {...props}>
        <DrawerItemList {...props} />
      </DrawerContentScrollView>
      <DrawerFooter versionInfo={versionInfo} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
