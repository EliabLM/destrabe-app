import React, { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { InviteOperator } from '../../components/InviteOperator';
import { RefundCaseList } from '../../components/RefundCaseList';
import { ToggleGroup } from '../../components/ui/toggle-group';
import type { AdminStackParamList } from '../../navigation/AdminStack';

type Section = 'refunds' | 'invitations';

const SECTIONS: { value: Section; label: string }[] = [
  { value: 'refunds', label: 'Devoluciones' },
  { value: 'invitations', label: 'Invitaciones' },
];

type Nav = NativeStackNavigationProp<AdminStackParamList, 'AdminHome'>;

export default function AdminHomeScreen() {
  const nav = useNavigation<Nav>();
  const [section, setSection] = useState<Section>('refunds');
  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      className="flex-1 gap-3 bg-background pt-5"
    >
      <View className="px-5">
        <ToggleGroup
          accessibilityLabel="Sección"
          variant="strong"
          options={SECTIONS}
          value={section}
          onValueChange={setSection}
        />
      </View>
      {section === 'refunds' ? (
        <RefundCaseList
          onOpen={(refundCase) => nav.navigate('RefundCase', { refundCase })}
        />
      ) : (
        <InviteOperator />
      )}
    </SafeAreaView>
  );
}
