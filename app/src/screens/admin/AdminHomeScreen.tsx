import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefundCaseList } from '../../components/RefundCaseList';
import { ToggleGroup } from '../../components/ui/toggle-group';

export default function AdminHomeScreen() {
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
      <RefundCaseList />
    </SafeAreaView>
  );
}
