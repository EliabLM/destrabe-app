// Barra de pestañas del Design: la elegida lleva el icono sobre una píldora.
import React from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LucideIcon } from 'lucide-react-native';
import { cn } from '../lib/utils';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export function TabBar({
  state,
  navigation,
  icons,
}: BottomTabBarProps & { icons: Record<string, LucideIcon> }) {
  return (
    <SafeAreaView edges={['bottom']} className="border-t border-border bg-card">
      <View role="tablist" className="flex-row px-1 pb-3.5 pt-1.5">
        {state.routes.map((route, index) => {
          const selected = state.index === index;
          const press = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!selected && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };
          return (
            <Pressable
              key={route.key}
              role="tab"
              accessibilityLabel={route.name}
              accessibilityState={{ selected }}
              onPress={press}
              className="min-h-touch flex-1 items-center justify-center gap-1 rounded-md active:bg-secondary"
            >
              <View
                className={cn(
                  'rounded-full px-3 py-1',
                  selected && 'bg-primary',
                )}
              >
                <Icon
                  as={icons[route.name]}
                  size={22}
                  className={
                    selected
                      ? 'text-primary-foreground'
                      : 'text-muted-foreground'
                  }
                />
              </View>
              <Text
                className={cn(
                  'font-semibold text-overline',
                  !selected && 'text-muted-foreground',
                )}
              >
                {route.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
