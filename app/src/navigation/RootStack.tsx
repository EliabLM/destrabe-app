import React from 'react';
import { BootScreen } from '../components/BootScreen';
import { authStore } from '../stores/authStore';
import { AuthStack } from './AuthStack';
import { OnboardingStack } from './OnboardingStack';
import { ClientStack } from './ClientStack';
import { OperatorTabs } from './OperatorTabs';
import OfflineScreen from '../screens/OfflineScreen';
import AdminScreen from '../screens/AdminScreen';

export function RootNavigator() {
  const token = authStore((s) => s.token);
  const user = authStore((s) => s.user);
  const profileReady = authStore((s) => s.profileReady);
  const sessionError = authStore((s) => s.sessionError);
  const loading = authStore((s) => s.hydrated && s.token != null && !s.user);

  if (!token) {
    return <AuthStack />;
  }

  if (!user && sessionError) {
    return <OfflineScreen />;
  }

  if (loading) {
    return <BootScreen />;
  }

  if (!user) {
    return <AuthStack />;
  }

  if (user.role === 'ADMIN') {
    return <AdminScreen />;
  }

  if (!profileReady) {
    return <OnboardingStack />;
  }

  if (user.role === 'CLIENT') {
    return <ClientStack />;
  }

  if (user.role === 'OPERATOR') {
    return <OperatorTabs />;
  }

  return <AuthStack />;
}
