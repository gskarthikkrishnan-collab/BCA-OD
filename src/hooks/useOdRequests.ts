import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { dataRepository } from '@/services/dataRepository';
import type {
  AttachmentRecord,
  CertificateAvailability,
  NewOdFormPayload,
  OdRequest,
  SportsResultType,
} from '@/types/domain';

export function useOdRequests() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['odRequests', user?.uid, user?.role],
    queryFn: () => {
      if (!user) return Promise.resolve([] as OdRequest[]);
      return dataRepository.listOdRequests(user);
    },
    enabled: Boolean(user),
  });
}

export function useOdRequestDetail(requestId?: string) {
  return useQuery({
    queryKey: ['odRequest', requestId],
    queryFn: () => (requestId ? dataRepository.getOdRequest(requestId) : Promise.resolve(null)),
    enabled: Boolean(requestId),
  });
}

export function useApprovalHistory(requestId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['approvalHistory', requestId, user?.uid],
    queryFn: () =>
      requestId ? dataRepository.getApprovalHistory(requestId, user) : Promise.resolve([]),
    enabled: Boolean(requestId && user),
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
