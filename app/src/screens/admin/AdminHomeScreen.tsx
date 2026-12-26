import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RefundCaseList } from '../../components/RefundCaseList';
import { ToggleGroup } from '../../components/ui/toggle-group';
import type { AdminStackParamList } from '../../navigation/AdminStack';

type Nav = NativeStackNavigationProp<AdminStackParamList, 'AdminHome'>;

export default function AdminHomeScreen() {
  const nav = useNavigation<Nav>();
  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 gap-3 bg-background pt-5"
    >
      <View className="px-5">
        <ToggleGroup
          accessibilityLabel="Sección"
          variant="strong"
          options={[{ value: 'refunds', label: 'Devoluciones' }]}
          value="refunds"
          onValueChange={() => {}}
        />
      </View>
      <RefundCaseList
        onOpen={(refundCase) => nav.navigate('RefundCase', { refundCase })}
      />
    </SafeAreaView>
  );
}
