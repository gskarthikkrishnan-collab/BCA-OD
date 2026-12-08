import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { isFirebaseConfigured } from '@/services/firebase/config';
import {
  buildBuiltinPresets,
  deleteReportPreset,
  deleteReportTemplate,
  executeReportExport,
  listAuthorizedStudents,
  saveReportPreset,
  saveReportTemplate,
  subscribeAuthorizedStudents,
  subscribeReportExports,
  subscribeReportPresets,
  subscribeReportTemplates,
} from '@/services/firebase/reportService';
import { BUILTIN_REPORT_TEMPLATES } from '@/lib/reporting/reportCatalog';
import type { OdRequest } from '@/types/domain';
import type {
  ReportExportAuditRecord,
  ReportQueryConfig,
  ReportTemplate,
} from '@/types/reporting';

export function useReportTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeReportTemplates(user, (items) => {
      queryClient.setQueryData(['reportTemplates', user.uid, user.role], items);
    });
    return () => unsub();
  }, [user, queryClient]);

  return useQuery({
    queryKey: ['reportTemplates', user?.uid, user?.role],
    queryFn: () =>
      Promise.resolve(
        BUILTIN_REPORT_TEMPLATES.filter((t) => user?.role !== 'student' || t.studentAllowed),
      ),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useReportPresets() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeReportPresets(user, (items) => {
      queryClient.setQueryData(['reportPresets', user.uid, user.role], items);
    });
    return () => unsub();
  }, [user, queryClient]);

  return useQuery({
    queryKey: ['reportPresets', user?.uid, user?.role],
    queryFn: () => (user ? Promise.resolve(buildBuiltinPresets(user)) : Promise.resolve([])),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useAuthorizedStudents() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;
    const unsub = subscribeAuthorizedStudents(user, (students) => {
      queryClient.setQueryData(['authorizedStudents', user.uid, user.role], students);
    });
    return () => unsub();
  }, [user, queryClient]);

  return useQuery({
    queryKey: ['authorizedStudents', user?.uid, user?.role],
    queryFn: () => (user ? listAuthorizedStudents(user) : Promise.resolve([])),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useReportExports() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;
    const unsub = subscribeReportExports(user, (items) => {
      queryClient.setQueryData(['reportExports', user.uid, user.role], items);
    });
    return () => unsub();
  }, [user, queryClient]);

  return useQuery({
    queryKey: ['reportExports', user?.uid, user?.role],
    queryFn: () => Promise.resolve([] as ReportExportAuditRecord[]),
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useSaveReportTemplateMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tpl: ReportTemplate) => {
      if (!user) throw new Error('Must be signed in.');
      return saveReportTemplate(user, tpl);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reportTemplates'] });
    },
  });
}

export function useDeleteReportTemplateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteReportTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reportTemplates'] });
    },
  });
}

export function useSaveReportPresetMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id?: string;
      name: string;
      description?: string;
      isShared?: boolean;
      config: ReportQueryConfig;
    }) => {
      if (!user) throw new Error('Must be signed in.');
      return saveReportPreset(user, input);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reportPresets'] });
    },
  });
}

export function useDeleteReportPresetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteReportPreset(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reportPresets'] });
    },
  });
}

export function useGenerateReportMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      requests: OdRequest[];
      config: ReportQueryConfig;
      template: ReportTemplate;
      isBlank: boolean;
    }) => {
      if (!user) throw new Error('Must be signed in.');
      return executeReportExport({
        actor: user,
        requests: params.requests,
        config: params.config,
        template: params.template,
        isBlank: params.isBlank,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reportExports'] });
    },
  });
}
