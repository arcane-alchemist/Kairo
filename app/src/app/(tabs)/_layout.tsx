import { TabMark } from '../../components/Motion';
import { View } from 'react-native';
import { CollectionGate } from '../../components/Collection';
import { useReducedMotion } from 'react-native-reanimated';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { COLORS, FONTS } from '../../theme/tokens';

const destinations = [
  ['index', 'Home', 'M3 11L12 3l9 8v10h-6v-7H9v7H3z'],
  ['events', 'Events', 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M3 10h18 M8 3v4 M16 3v4 M8 15h3'],
  ['mint', 'Mint', 'M12 5v14 M5 12h14'],
  ['gallery', 'Gallery', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  [
    'settings',
    'Settings',
    'M3 7h4m6 0h8M3 17h8m6 0h4M7 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M11 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  ],
] as const;

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const still = useReducedMotion();
  return (
    <CollectionGate>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          animation: still ? 'none' : 'fade',
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: COLORS.action,

          tabBarItemStyle: { borderRadius: 20, marginHorizontal: 4 },
          tabBarInactiveTintColor: COLORS.muted,
          tabBarStyle: {
            backgroundColor: COLORS.paper,
            borderTopColor: COLORS.line,
            borderTopWidth: 1,
            height: 72 + bottom,
            paddingBottom: bottom + 4,
            paddingTop: 8,
          },
          tabBarLabelStyle: {
            fontFamily: FONTS.bodySemi,
            fontSize: 12,
            marginTop: 4,
          },
        }}
      >
        <Tabs.Screen name="organize" options={{ href: null }} />
        {destinations.map(([name, title, path]) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title,
              tabBarIcon: ({ color, focused }) => (
                <TabMark focused={focused}>
                  <View
                    style={
                      name === 'mint'
                        ? {
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: focused ? COLORS.highlight : COLORS.ink,
                          }
                        : undefined
                    }
                  >
                    <Svg width={23} height={23} viewBox="0 0 24 24">
                      <Path
                        d={path}
                        stroke={name === 'mint' ? (focused ? COLORS.ink : COLORS.paper) : String(color)}
                        fill="none"
                        strokeWidth={focused ? 2.3 : 1.7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </View>
                </TabMark>
              ),
            }}
          />
        ))}
      </Tabs>
    </CollectionGate>
  );
}
