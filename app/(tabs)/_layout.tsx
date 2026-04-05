import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Home, MessageCircle, Pill, Activity, LayoutGrid } from 'lucide-react-native';
import { colors, typography, shadows } from '../../lib/theme';

function TabIcon({ focused, icon: Icon, color }: { focused: boolean; icon: any; color: string }) {
  return (
    <View
      style={focused
        ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 }
        : { paddingVertical: 6 }
      }
    >
      <Icon size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
    </View>
  );
}

export default function TabLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary[600],
        tabBarInactiveTintColor: colors.gray[400],
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopWidth: 0,
          height: 88,
          paddingTop: 8,
          paddingBottom: 28,
          ...shadows.lg,
        },
        tabBarLabelStyle: {
          fontFamily: typography.fontFamilySemiBold,
          fontSize: 11,
          marginTop: 4,
          letterSpacing: 0.2,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} icon={Home} color={color} />,
          tabBarAccessibilityLabel: t('tabs.home'),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: t('tabs.chat'),
          tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} icon={MessageCircle} color={color} />,
          tabBarAccessibilityLabel: t('tabs.a11yChat'),
        }}
      />
      <Tabs.Screen
        name="medications"
        options={{
          title: t('tabs.medications'),
          tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} icon={Pill} color={color} />,
          tabBarAccessibilityLabel: t('tabs.medications'),
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          title: t('tabs.health'),
          tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} icon={Activity} color={color} />,
          tabBarAccessibilityLabel: t('tabs.a11yHealth'),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t('tabs.services'),
          tabBarIcon: ({ color, focused }) => <TabIcon focused={focused} icon={LayoutGrid} color={color} />,
          tabBarAccessibilityLabel: t('tabs.a11yServices'),
        }}
      />
    </Tabs>
  );
}
