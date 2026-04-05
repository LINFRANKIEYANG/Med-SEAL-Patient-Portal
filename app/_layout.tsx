import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '../lib/auth';
import { setCurrentPatientId } from '../lib/api';
import { colors } from '../lib/theme';
import { AdaptiveTypographyProvider } from '../lib/adaptive-typography';
import { I18nGate } from '../components/I18nGate';

// Evidence-based font system (docs/medseal-typography-study-and-guidance.md)
import {
  OpenSans_400Regular,
  OpenSans_600SemiBold,
  OpenSans_700Bold,
} from '@expo-google-fonts/open-sans';
import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible';
import {
  RobotoMono_400Regular,
  RobotoMono_500Medium,
} from '@expo-google-fonts/roboto-mono';

SplashScreen.preventAutoHideAsync();

/** Computes patient age from ISO date string. */
function computeAge(dateOfBirth?: string): number | undefined {
  if (!dateOfBirth) return undefined;
  const dob = new Date(dateOfBirth);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

/** Syncs FHIR patient ID + wraps children with adaptive typography. */
function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  useEffect(() => {
    setCurrentPatientId(user?.fhirPatientId || null);
  }, [user?.fhirPatientId]);

  const age = computeAge(user?.dateOfBirth);

  return (
    <AdaptiveTypographyProvider age={age}>
      {children}
    </AdaptiveTypographyProvider>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    // Primary body/UI — Open Sans (ODPHP-recommended, NUHS-aligned)
    OpenSans_400Regular,
    OpenSans_600SemiBold,
    OpenSans_700Bold,
    // Clinical safety — Atkinson Hyperlegible (Braille Institute)
    AtkinsonHyperlegible_400Regular,
    AtkinsonHyperlegible_700Bold,
    // Numerical data — Roboto Mono (monospaced digits)
    RobotoMono_400Regular,
    RobotoMono_500Medium,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <I18nGate>
      <AuthProvider>
        <AppShell>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="login" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="checkin" />
          <Stack.Screen name="lifestyle" />
          <Stack.Screen name="analytics" />
          <Stack.Screen name="insights" />
          <Stack.Screen name="appointments" />
          <Stack.Screen name="escalations" />
          <Stack.Screen name="timeline" />
          <Stack.Screen name="caregiver" />
          <Stack.Screen name="education" />
          <Stack.Screen name="satisfaction" />
        </Stack>
        </AppShell>
      </AuthProvider>
    </I18nGate>
  );
}
