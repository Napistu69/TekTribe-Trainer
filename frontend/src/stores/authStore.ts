import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  isAuthenticated: boolean;
  userId: string | null;
  sessionToken: string | null;
  userEmail: string | null;
  walletAddress: string | null;
  tektribeId: string | null;
  passkeyPubkey: string | null;
  displayName: string | null;
  isNewUser: boolean;
  lockdownActive: boolean;
  
  setAuth: (data: {
    userId: string;
    sessionToken: string;
    userEmail?: string | null;
    walletAddress?: string | null;
    tektribeId?: string | null;
    passkeyPubkey?: string | null;
    displayName?: string | null;
    isNewUser: boolean;
    lockdownActive: boolean;
  }) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      userId: null,
      sessionToken: null,
      userEmail: null,
      walletAddress: null,
      tektribeId: null,
      passkeyPubkey: null,
      displayName: null,
      isNewUser: false,
      lockdownActive: true,
      
      setAuth: (data) =>
        set({
          isAuthenticated: true,
          userId: data.userId,
          sessionToken: data.sessionToken,
          userEmail: data.userEmail ?? null,
          walletAddress: data.walletAddress ?? null,
          tektribeId: data.tektribeId ?? null,
          passkeyPubkey: data.passkeyPubkey ?? null,
          displayName: data.displayName ?? null,
          isNewUser: data.isNewUser,
          lockdownActive: data.lockdownActive,
        }),
      
      logout: () =>
        set({
          isAuthenticated: false,
          userId: null,
          sessionToken: null,
          userEmail: null,
          walletAddress: null,
          tektribeId: null,
          passkeyPubkey: null,
          displayName: null,
          isNewUser: false,
          lockdownActive: true,
        }),
    }),
    { name: 'tektribe-auth' }
  )
);
