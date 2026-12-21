import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { dataRepository } from '@/services/dataRepository';
import { isFirebaseConfigured } from '@/services/firebase/config';
import type { HodOverrideTargetStatus } from '@/services/firebase/odService';
import type {
  AttachmentRecord,
  CertificateAvailability,
  CompletionMethod,
  NewOdFormPayload,
  OdRequest,
  SportsResultType,
} from '@/types/domain';

export function useOdRequests() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;
    const unsubscribe = dataRepository.subscribeOdRequests(user, (items) => {
      queryClient.setQueryData(['odRequests', user.uid, user.role], items);
    });
    return () => unsubscribe();
  }, [user, queryClient]);

  return useQuery({
    queryKey: ['odRequests', user?.uid, user?.role],
    queryFn: () => {
      if (!user) return Promise.resolve([] as OdRequest[]);
      return dataRepository.listOdRequests(user);
    },
    enabled: Boolean(user),
    staleTime: Infinity,
  });
}

export function useOdRequestDetail(requestId?: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!requestId || !isFirebaseConfigured) return;
    const unsubscribe = dataRepository.subscribeOdRequest(requestId, (item) => {
      queryClient.setQueryData(['odRequest', requestId], item);
    });
    return () => unsubscribe();
  }, [requestId, queryClient]);

  return useQuery({
    queryKey: ['odRequest', requestId],
    queryFn: () => (requestId ? dataRepository.getOdRequest(requestId) : Promise.resolve(null)),
    enabled: Boolean(requestId),
    staleTime: Infinity,
  });
}

export function useApprovalHistory(requestId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!requestId || !user || !isFirebaseConfigured) return;
    const unsubscribe = dataRepository.subscribeApprovalHistory(requestId, user, (entries) => {
      queryClient.setQueryData(['approvalHistory', requestId, user.uid], entries);
    });
    return () => unsubscribe();
  }, [requestId, user, queryClient]);

  return useQuery({
    queryKey: ['approvalHistory', requestId, user?.uid],
    queryFn: () =>
      requestId ? dataRepository.getApprovalHistory(requestId, user) : Promise.resolve([]),
    enabled: Boolean(requestId && user),
    staleTime: Infinity,
  });
}

export function useSubmitOdMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      payload,
      draftId,
    }: {
      payload: NewOdFormPayload;
      draftId?: string;
    }) => {
      if (!user) throw new Error('Must be signed in to submit an OD request.');
      return dataRepository.submitOdRequest(user, payload, draftId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useReviewOdMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      requestId,
      decision,
      comments,
    }: {
      requestId: string;
      decision: 'approve' | 'reject';
      comments?: string;
    }) => {
      if (!user) throw new Error('Must be signed in to review requests.');
      return dataRepository.reviewOdRequest(user, requestId, decision, comments);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['odRequest', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['approvalHistory', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useSubmitSportsCompletionMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      requestId: string;
      certificateAvailability?: CertificateAvailability;
      sportsResult?: SportsResultType;
      sportsResultDetail?: string;
      completionNotes?: string;
      completionAttachments: AttachmentRecord[];
    }) => {
      if (!user) throw new Error('Must be signed in to submit completion proof.');
      return dataRepository.submitSportsCompletion(user, input);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['odRequest', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['approvalHistory', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useCompleteOdRequestsMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      requestIds: string[];
      method: CompletionMethod;
      attachments?: AttachmentRecord[];
      withoutProofReason?: string;
      notes?: string;
      eventGroupKey?: string;
    }) => {
      if (!user) throw new Error('Must be signed in to confirm event completion.');
      return dataRepository.completeOdRequests(user, input);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      variables.requestIds.forEach((id) => {
        queryClient.invalidateQueries({ queryKey: ['odRequest', id] });
        queryClient.invalidateQueries({ queryKey: ['approvalHistory', id] });
      });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useVerifySportsCompletionMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      requestId: string;
      decision: 'verify' | 'request_update';
      notes?: string;
    }) => {
      if (!user) throw new Error('Must be signed in to verify completion.');
      return dataRepository.verifySportsCompletion(user, input);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['odRequest', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['approvalHistory', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useHodOverrideOdMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      requestId,
      nextStatus,
      comments,
    }: {
      requestId: string;
      nextStatus: HodOverrideTargetStatus;
      comments?: string;
    }) => {
      if (!user) throw new Error('Must be signed in as HOD to override OD status.');
      return dataRepository.hodOverrideOdStatus(user, requestId, nextStatus, comments);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['odRequest', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['approvalHistory', variables.requestId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useDeleteOdMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (requestId: string) => {
      if (!user) throw new Error('Must be signed in as HOD to delete OD requests.');
      return dataRepository.deleteOdRequest(user, requestId);
    },
    onSuccess: (_data, requestId) => {
      queryClient.invalidateQueries({ queryKey: ['odRequests'] });
      queryClient.invalidateQueries({ queryKey: ['odRequest', requestId] });
      queryClient.invalidateQueries({ queryKey: ['approvalHistory', requestId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
