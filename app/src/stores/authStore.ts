import { create } from 'zustand';
import { UserRole, type AuthUser } from '@destrabe/shared';
import { secureStorage } from '../lib/secureStorage';
import { getMe } from '../lib/apiMe';
import { otpSignOut } from '../lib/apiAuth';
import { featuresStore } from './featuresStore';
import { operatorStore } from './operatorStore';

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  role: string | null;
  hydrated: boolean;
  profileReady: boolean;
  sessionError: 'unreachable' | null;
  login: (
    token: string,
    user: AuthUser,
    options?: { welcome?: boolean },
  ) => Promise<void>;
  logout: () => Promise<void>;
  clearLocalSession: () => Promise<void>;
  hydrate: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

const signOutLocallyAnyway = () => undefined;

export const authStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  role: null,
  hydrated: false,
  profileReady: false,
  sessionError: null,

  login: async (token, user, options) => {
    await secureStorage.setToken(token);
    await secureStorage.setUserId(user.id);
    const profileReady = user.role === 'CLIENT' && !options?.welcome;
    set({ token, user, role: user.role, hydrated: true, profileReady });
    void featuresStore.getState().load(user.id);
  },

  logout: async () => {
    if (get().token) await otpSignOut().catch(signOutLocallyAnyway);
    await get().clearLocalSession();
  },
  clearLocalSession: async () => {
    await secureStorage.clearAll();
    featuresStore.getState().reset();
    operatorStore.setState({ vehicleTypes: null, notice: null });
    set({
      token: null,
      user: null,
      role: null,
      hydrated: true,
      profileReady: false,
      sessionError: null,
    });
  },

  hydrate: async () => {
    const token = await secureStorage.getToken();
    if (token) {
      set({ token });
      try {
        const { user, clientProfile, operatorProfile } = await getMe();
        if (get().token !== token) return;
        const role = user.role as UserRole;
        void featuresStore.getState().load(user.id);
        set({
          sessionError: null,
          user: { id: user.id, phone: user.phoneNumber, role },
          role,
          profileReady:
            role === UserRole.CLIENT ||
            (role === UserRole.OPERATOR && Boolean(operatorProfile)) ||
            (role === UserRole.ADMIN &&
              Boolean(clientProfile || operatorProfile)),
        });
      } catch (err: unknown) {
        if (get().token !== token) return;
        const status = (err as { response?: { status?: number } })?.response
          ?.status;
        if (status === undefined || status >= 500) {
          set({ sessionError: 'unreachable' });
        } else {
          await get().clearLocalSession();
        }
      }
      set({ hydrated: true });
    } else {
      set({ hydrated: true });
    }
  },

  setUser: (user: AuthUser | null) => {
    set({ user, role: user?.role ?? null });
  },
}));
