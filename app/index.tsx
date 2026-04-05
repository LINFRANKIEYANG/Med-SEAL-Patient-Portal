import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, APP_NAME } from '../lib/theme';

export default function Index() {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return (
      <View
        style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}
        accessibilityLabel={t('appLoading.a11y', { appName: APP_NAME })}
        accessibilityLiveRegion="polite"
      >
        <ActivityIndicator size="large" color={colors.primary[500]} accessibilityLabel={t('appLoading.a11ySpinner')} />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;
  return <Redirect href="/(tabs)" />;
}
