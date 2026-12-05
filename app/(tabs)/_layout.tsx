import { Tabs } from 'expo-router';
import { BottomNavigation } from '../../src/components/BottomNavigation';

export default function TrackerTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={props => <BottomNavigation {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Overview' }} />
      <Tabs.Screen name="expenses" options={{ title: 'Expenses' }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
