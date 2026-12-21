import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isFirebaseConfigured, getMissingFirebaseEnvKeys } from '@/services/firebase/config';
import {
  fetchDynamicRoleAllowlist,
  fetchUserProfile,
  firebaseCompleteGoogleProfile,
  firebaseSignInWithGoogle,
  firebaseSignOut,
  subscribeFirebaseAuth,
  type GoogleSignInOutcome,
  type PendingGoogleOnboarding,
} from '@/services/firebase/authService';
import { resolveAuthorizedRole } from '@/lib/authPolicy';
import type { CompleteProfileInput, UserProfile, UserRole } from '@/types/domain';

interface AuthContextValue {
  user: UserProfile | null;
  pendingOnboarding: PendingGoogleOnboarding | null;
  loading: boolean;
  isConfigured: boolean;
  missingEnvKeys: string[];
  signInWithGoogle: () => Promise<GoogleSignInOutcome>;
  completeOnboarding: (input: CompleteProfileInput) => Promise<UserProfile>;
  cancelOnboarding: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'student':
      return '/student';
    case 'faculty':
      return '/faculty';
    case 'lab_assistant':
      return '/lab-assistant';
    case 'hod':
      return '/hod';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingOnboarding, setPendingOnboarding] = useState<PendingGoogleOnboarding | null>(null);
  const [loading, setLoading] = useState(true);
  const missingEnvKeys = getMissingFirebaseEnvKeys();
  const isConfigured = isFirebaseConfigured;

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return undefined;
    }

    const unsubscribe = subscribeFirebaseAuth(async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setPendingOnboarding(null);
        setLoading(false);
        return;
      }

      const allowlist = await fetchDynamicRoleAllowlist();
      const authCheck = resolveAuthorizedRole(firebaseUser.email, allowlist);
      if (!authCheck.allowed || !authCheck.role) {
        await firebaseSignOut();
        setUser(null);
        setPendingOnboarding(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(firebaseUser.uid);
        if (profile) {
          if (!profile.isActive) {
            await firebaseSignOut();
            setUser(null);
          } else {
            setUser(profile.role === authCheck.role ? profile : { ...profile, role: authCheck.role });
          }
          setPendingOnboarding(null);
        } else {
          setUser(null);
          setPendingOnboarding({
            uid: firebaseUser.uid,
            email: firebaseUser.email!.trim().toLowerCase(),
            displayName:
              firebaseUser.displayName?.trim() || firebaseUser.email!.split('@')[0] || 'User',
            photoURL: firebaseUser.photoURL ?? undefined,
            role: authCheck.role,
          });
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [isConfigured]);

  const signInWithGoogle = async (): Promise<GoogleSignInOutcome> => {
    const outcome = await firebaseSignInWithGoogle();
    if (outcome.status === 'authenticated') {
      setPendingOnboarding(null);
      setUser(outcome.profile);
    } else {
      setUser(null);
      setPendingOnboarding(outcome.pending);
    }
    return outcome;
  };

  const completeOnboarding = async (input: CompleteProfileInput): Promise<UserProfile> => {
    if (!pendingOnboarding) {
      throw new Error('No pending Google session found.');
    }
    const profile = await firebaseCompleteGoogleProfile(pendingOnboarding, input);
    setPendingOnboarding(null);
    setUser(profile);
    return profile;
  };

  const cancelOnboarding = async () => {
    await firebaseSignOut();
    setPendingOnboarding(null);
    setUser(null);
  };

  const signOut = async () => {
    await firebaseSignOut();
    setPendingOnboarding(null);
    setUser(null);
  };

  const refreshProfile = async () => {
    if (!user) return;
    const next = await fetchUserProfile(user.uid);
    if (next) setUser(next);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        pendingOnboarding,
        loading,
        isConfigured,
        missingEnvKeys,
        signInWithGoogle,
        completeOnboarding,
        cancelOnboarding,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
