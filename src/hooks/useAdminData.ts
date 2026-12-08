import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dataRepository } from '@/services/dataRepository';
import { isFirebaseConfigured } from '@/services/firebase/config';

export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: () => dataRepository.listDepartments(),
    enabled: isFirebaseConfigured,
  });
}

export function useFacultyList(departmentId?: string) {
  return useQuery({
    queryKey: ['facultyList', departmentId ?? 'all'],
    queryFn: () => dataRepository.listFaculty(departmentId),
    enabled: isFirebaseConfigured,
  });
}

export function useStaffList(departmentId?: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsubscribe = dataRepository.subscribeStaff(departmentId, (staff) => {
      queryClient.setQueryData(['staffList', departmentId ?? 'all'], staff);
    });
    return () => unsubscribe();
  }, [departmentId, queryClient]);

  return useQuery({
    queryKey: ['staffList', departmentId ?? 'all'],
    queryFn: () => dataRepository.listStaff(departmentId),
    enabled: isFirebaseConfigured,
    staleTime: Infinity,
  });
}

export function useSystemSettings() {
  return useQuery({
    queryKey: ['systemSettings'],
    queryFn: () => dataRepository.getSystemSettings(),
  });
}
