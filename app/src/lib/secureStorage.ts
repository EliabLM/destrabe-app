import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'destrabe.token';
const USER_ID_KEY = 'destrabe.userId';
const FEATURES_KEY = 'destrabe.features';
const WELCOMED_KEY = 'destrabe.welcomed';
const SEEN_CANCELLATION_KEY = 'destrabe.seenCancellation';

export const secureStorage = {
  async getToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  },

  async deleteToken(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  },

  async getUserId(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(USER_ID_KEY);
    } catch {
      return null;
    }
  },

  async setUserId(userId: string): Promise<void> {
    await SecureStore.setItemAsync(USER_ID_KEY, userId);
  },

  async deleteUserId(): Promise<void> {
    await SecureStore.deleteItemAsync(USER_ID_KEY);
  },

  async getFeatures(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(FEATURES_KEY);
    } catch {
      return null;
    }
  },

  async setFeatures(value: string): Promise<void> {
    await SecureStore.setItemAsync(FEATURES_KEY, value);
  },

  async wasWelcomed(userId: string): Promise<boolean> {
    try {
      return (
        (await SecureStore.getItemAsync(`${WELCOMED_KEY}.${userId}`)) != null
      );
    } catch {
      return false;
    }
  },

  async setWelcomed(userId: string): Promise<void> {
    await SecureStore.setItemAsync(`${WELCOMED_KEY}.${userId}`, '1');
  },

  async getSeenCancellation(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(SEEN_CANCELLATION_KEY);
    } catch {
      return null;
    }
  },

  async setSeenCancellation(serviceId: string): Promise<void> {
    await SecureStore.setItemAsync(SEEN_CANCELLATION_KEY, serviceId);
  },

  async clearAll(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_ID_KEY);
    await SecureStore.deleteItemAsync(FEATURES_KEY);
  },
};
