import type { UserRole } from '@/types/domain';
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export function useDepartmentUsers(departmentId?: string) {
  return useQuery({
    queryKey: ['departmentUsers', departmentId ?? 'all'],
    queryFn: () => dataRepository.listAllDepartmentUsers(departmentId),
    enabled: isFirebaseConfigured,
  });
}

export function useUpdateRoleAllowlistMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      facultyEmails: string[];
      removedFacultyEmails?: string[];
      labAssistantEmails: string[];
      roleOverrides?: Record<string, UserRole>;
      facultyApprovalAccess?: Record<string, boolean>;
    }) => dataRepository.updateRoleAllowlist(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['systemSettings'] });
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      queryClient.invalidateQueries({ queryKey: ['facultyList'] });
      queryClient.invalidateQueries({ queryKey: ['departmentUsers'] });
    },
  });
}

export function useUpdateUserRoleAndPermissionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      uid?: string;
      email: string;
      role?: UserRole;
      canApprove?: boolean;
    }) => dataRepository.updateUserRoleAndPermissions(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['systemSettings'] });
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      queryClient.invalidateQueries({ queryKey: ['facultyList'] });
      queryClient.invalidateQueries({ queryKey: ['departmentUsers'] });
    },
  });
}
