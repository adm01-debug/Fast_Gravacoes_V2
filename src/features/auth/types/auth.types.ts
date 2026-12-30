import { createContext } from 'react';
import type { User, Session } from '@supabase/supabase-js';

export type AppRole = 'coordinator' | 'operator' | 'manager' | 'admin';

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
}

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  // true quando a leitura do papel falhou/estourou o tempo (rede lenta). E
  // diferente de "usuário sem papel": o acesso deve oferecer tentar de novo,
  // não rebaixar a pessoa.
  roleLoadFailed: boolean;
  refetchUserData: () => Promise<void>;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  isCoordinator: boolean;
  isOperator: boolean;
  isManager: boolean;
  isAdmin: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

