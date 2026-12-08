import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { dataRepository } from '@/services/dataRepository';
import { isFirebaseConfigured } from '@/services/firebase/config';

export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user?.uid || !isFirebaseConfigured) return;
    const unsubscribe = dataRepository.subscribeNotifications(user.uid, (items) => {
      queryClient.setQueryData(['notifications', user.uid], items);
    });
    return () => unsubscribe();
  }, [user?.uid, queryClient]);

  return useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => (user ? dataRepository.listNotifications(user.uid) : Promise.resolve([])),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useMarkNotificationRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => dataRepository.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => {
      if (!user) return Promise.resolve();
      return dataRepository.markAllNotificationsRead(user.uid);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
    },
  });
}
