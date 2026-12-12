import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role, SetupInput, SignInInput } from '@jcoms/domain';
import { api, ApiError } from './api';

/** Who is signed in on this device (AUTH-2). */
export interface Staff {
  id: number;
  name: string;
  role: Role;
}

export interface SignInList {
  needsSetup: boolean;
  /** Only the shop PC itself may set up the owner. */
  canSetUpHere: boolean;
  staff: (Staff & { lockedUntil: string | null })[];
}

export const sessionKeys = { me: ['me'] as const, signIn: ['sign-in'] as const, staff: ['staff'] as const };

/** The signed-in person, or null when nobody is. Undefined while loading. */
export function useMe() {
  return useQuery({
    queryKey: sessionKeys.me,
    queryFn: async () => {
      try {
        return (await api<{ staff: Staff }>('GET', '/me')).staff;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: Infinity,
  });
}

export function useSignInList(enabled = true) {
  return useQuery({ queryKey: sessionKeys.signIn, queryFn: () => api<SignInList>('GET', '/sign-in'), enabled, staleTime: 0 });
}

/** After signing in or out, everything on screen belongs to someone else: start afresh. */
function useAfterSessionChange() {
  const queryClient = useQueryClient();
  return (staff: Staff | null) => {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionKeys.me[0] });
    queryClient.setQueryData(sessionKeys.me, staff);
  };
}

export function useSignIn() {
  const after = useAfterSessionChange();
  return useMutation({
    mutationFn: (input: SignInInput) => api<{ staff: Staff }>('POST', '/sign-in', input),
    onSuccess: ({ staff }) => after(staff),
  });
}

export function useSetup() {
  const after = useAfterSessionChange();
  return useMutation({
    mutationFn: (input: SetupInput) => api<{ staff: Staff }>('POST', '/setup', input),
    onSuccess: ({ staff }) => after(staff),
  });
}

export function useSignOut() {
  const after = useAfterSessionChange();
  return useMutation({
    mutationFn: () => api<void>('POST', '/sign-out'),
    onSuccess: () => after(null),
  });
}
