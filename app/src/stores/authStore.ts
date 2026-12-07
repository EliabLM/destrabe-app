import { create } from 'zustand';
import { UserRole, type AuthUser } from '@destrabe/shared';
import { secureStorage } from '../lib/secureStorage';
import { getMe } from '../lib/apiMe';
import { otpSignOut } from '../lib/apiAuth';
import { featuresStore } from './featuresStore';

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  role: string | null;
  hydrated: boolean;
  /** True when the user has the required profile for their role. */
  profileReady: boolean;
  /** `unreachable`: hay token pero no se pudo validar (sin red o 5xx). */
  sessionError: 'unreachable' | null;
  /** `welcome`: el cliente pasa primero por la bienvenida. */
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
    // CLIENT profile is lazy-created on first service; treat as ready.
    const profileReady = user.role === 'CLIENT' && !options?.welcome;
    set({ token, user, role: user.role, hydrated: true, profileReady });
    void featuresStore.getState().load(user.id);
  },

  logout: async () => {
    try {
      if (get().token) await otpSignOut();
    } catch {
      // Sin red no se puede revocar en el servidor; la sesión local se cierra igual.
    } finally {
      await get().clearLocalSession();
    }
  },
  clearLocalSession: async () => {
    await secureStorage.clearAll();
    featuresStore.getState().reset();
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
      // `sessionError` se conserva hasta saber algo: un reintento no debe
      // sacar de Sin conexión a la pantalla de carga.
      set({ token });
      try {
        const { user, clientProfile, operatorProfile } = await getMe();
        // Mientras tanto se cerró la sesión o entró otra: no se pisa.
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
        // Solo un 401 invalida la sesión; sin red se conserva y se reintenta.
        const status = (err as { response?: { status?: number } })?.response
          ?.status;
        // Sin respuesta o 5xx: se conserva. Cualquier otro 4xx invalida.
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
