import { create } from 'zustand';

export interface CurrentUser {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  permissions: string[];
}

interface AuthState {
  user: CurrentUser | null;
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated';
  setUser: (user: CurrentUser | null) => void;
  setStatus: (status: AuthState['status']) => void;
  can: (permission: string) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'idle',
  setUser: (user) => set({ user }),
  setStatus: (status) => set({ status }),
  can: (permission: string) => get().user?.permissions.includes(permission) ?? false,
}));
