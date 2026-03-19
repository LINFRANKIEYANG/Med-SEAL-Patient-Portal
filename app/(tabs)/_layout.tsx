import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { Home, Activity, MessageCircle, Pill, Menu } from 'lucide-react-native';
import { colors, typography } from '../../lib/theme';

export default function TabLayout() {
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
          shadowColor: colors.black,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.06,
          shadowRadius: 12,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontFamily: typography.fontFamilySemiBold,
          fontSize: 11,
          marginTop: 4,
          letterSpacing: 0.2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 } : { paddingVertical: 6 }}>
              <Home size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 } : { paddingVertical: 6 }}>
              <MessageCircle size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="medications"
        options={{
          title: 'Meds',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 } : { paddingVertical: 6 }}>
              <Pill size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          title: 'Progress',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 } : { paddingVertical: 6 }}>
              <Activity size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'Menu',
          tabBarIcon: ({ color, focused }) => (
            <View style={focused ? { backgroundColor: colors.primary[50], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 } : { paddingVertical: 6 }}>
              <Menu size={24} color={color} strokeWidth={focused ? 2.5 : 1.5} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}
