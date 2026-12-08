import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { SportsOdWizard } from '@/components/od/SportsOdWizard';
import { TEST_REQUESTS, TEST_USERS } from './fixtures';

const mockMutateAsync = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: TEST_USERS.student,
    loading: false,
    isConfigured: true,
  }),
}));

vi.mock('@/hooks/useAdminData', () => ({
  useStaffList: () => ({
    data: [TEST_USERS.faculty, TEST_USERS.hod],
    isLoading: false,
  }),
  useSystemSettings: () => ({
    data: { maxUploadSizeMb: 5 },
  }),
}));

vi.mock('@/hooks/useOdRequests', () => ({
  useSubmitOdMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

describe('SportsOdWizard Dynamic Forms (Practice vs External Tournament)', () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    localStorage.clear();
  });

  it('skips proof and certificate questions for Inside College Sports Practice', async () => {
    mockMutateAsync.mockResolvedValueOnce(TEST_REQUESTS.sportsInsidePractice);

    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <SportsOdWizard initialActivityType="Sports Practice" onClose={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Step 0: Sport & Venue (Inside Practice preselected)
    fireEvent.change(screen.getByPlaceholderText(/South Zone Inter-University/i), {
      target: { value: 'Morning Cricket Nets Session' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 1: Participation & Schedule
    await waitFor(() => {
      expect(screen.getByText('Participation Type')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText(/Explain the sports practice/i), {
      target: { value: 'Preparing college cricket squad for zonal fixtures.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 2: Authority & Policy -> Zero proof, NO certificate question, NO file input!
    await waitFor(() => {
      expect(screen.getByText('No Proof or Certificate Required')).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/Will the organizer provide a participation certificate/i),
    ).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /Dr\. Meera Nair/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 3: Confirm & Submit
    await waitFor(() => {
      expect(screen.getByText('Morning Cricket Nets Session')).toBeInTheDocument();
      expect(screen.getByText('Proof not required')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const callArg = mockMutateAsync.mock.calls[0]?.[0];
    expect(callArg.payload.odType).toBe('sports');
    expect(callArg.payload.sportsLocationType).toBe('inside_practice');
    expect(callArg.payload.attachments).toEqual([]);
    expect(callArg.payload.certificateAvailability).toBeUndefined();
  });

  it('reveals team fields and certificate availability question for External Inter-College Tournaments', async () => {
    mockMutateAsync.mockResolvedValueOnce(TEST_REQUESTS.sportsOutsideApproved);

    render(
      <MemoryRouter>
        <ToastProvider>
          <SportsOdWizard initialActivityType="Inter-College Tournament" onClose={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText(/South Zone Inter-University/i), {
      target: { value: 'Anna University Zonal Cricket Cup' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Anna University Sports Board/i), {
      target: { value: 'Anna University Sports Board' },
    });
    fireEvent.change(screen.getByPlaceholderText(/College Ground \/ YMCA/i), {
      target: { value: 'CEG Ground, Chennai' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 1: Select Team participation -> conditional Team Name & Captain appear
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Team' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Team' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Alpha BCA XI/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText(/Alpha BCA XI/i), {
      target: { value: 'Alpha BCA XI' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Captain full name/i), {
      target: { value: 'Aarav Sharma' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Explain the sports practice/i), {
      target: { value: 'Representing Alpha BCA team in Zonal Cricket Tournament.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 2: Shows Certificate Availability question for outside_tournament!
    await waitFor(() => {
      expect(
        screen.getByText(/Will the organizer provide a participation certificate/i),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('radio', { name: /Dr\. Meera Nair/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    await waitFor(() => {
      expect(screen.getByText('Team · Alpha BCA XI')).toBeInTheDocument();
      expect(screen.getByText('Post-activity required')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });
    const callArg = mockMutateAsync.mock.calls[0]?.[0];
    expect(callArg.payload.odType).toBe('sports');
    expect(callArg.payload.sportsLocationType).toBe('outside_tournament');
    expect(callArg.payload.participationType).toBe('team');
    expect(callArg.payload.teamName).toBe('Alpha BCA XI');
    expect(callArg.payload.certificateAvailability).toBe('yes');
  });
});
