import Feather from '@expo/vector-icons/Feather';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerLoading } from '../src/components/LedgerLoading';
import { ToastProvider } from '../src/components/Toast';
import { EmptyState, Screen } from '../src/components/ui';
import { LedgerProvider } from '../src/local/ledger';
import { loadLedger, type LedgerState } from '../src/local/repository';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';

export default function RootLayout() {
  const [records, setRecords] = useState<LedgerState>();
  const [failed, setFailed] = useState(false);
  const [showLoading, setShowLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { if (active) setShowLoading(true); }, 180);
    loadLedger().then(value => {
      if (active) setRecords(value);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  return <SafeAreaProvider>
    {records ? <LedgerProvider initial={records}>
      <ThemeProvider initialChoice={records.theme}><ToastProvider><Routes /></ToastProvider></ThemeProvider>
    </LedgerProvider> : <ThemeProvider>
      {failed || showLoading ? <Screen title="Budgetry">
        {failed ? <EmptyState icon="alert-circle" title="Records couldn’t load"
          message="Try opening your local records again." action="Try again" onPress={() => {
            setFailed(false);
            setShowLoading(false);
            setAttempt(value => value + 1);
          }} /> : <LedgerLoading />}
      </Screen> : null}
    </ThemeProvider>}
  </SafeAreaProvider>;
}

function Routes() {
  const [loaded, error] = useFonts(Feather.font);
  const { palette, reducedMotion } = useTheme();
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: palette.background }} />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background }, animation: reducedMotion ? 'none' : 'default' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="expense" options={{ presentation: 'modal' }} />
      <Stack.Screen name="expense-history" />
      <Stack.Screen name="budget-edit" />
      <Stack.Screen name="categories" />
      <Stack.Screen name="recovery" />
    </Stack>
  );
}
