import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { InternalOdWizard } from '@/components/od/InternalOdWizard';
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
    data: [TEST_USERS.faculty, TEST_USERS.otherFaculty, TEST_USERS.hod],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useOdRequests', () => ({
  useSubmitOdMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

describe('InternalOdWizard Flow (HOD & Faculty Selection + No Proof Required)', () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    localStorage.clear();
  });

  it('shows HOD alongside faculty members and completes the short 3-step Internal OD submission without proof fields', async () => {
    mockMutateAsync.mockResolvedValueOnce({
      ...TEST_REQUESTS.internalPending,
      assignedFacultyId: TEST_USERS.hod.uid,
      assignedFacultyName: TEST_USERS.hod.name,
    });

    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <InternalOdWizard initialWorkType="Technical Work" onClose={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Step 1: auto-filled student info, quick location chip, work title & description, zero file inputs
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText('24BCA041')).toBeInTheDocument();
    expect(screen.getByText('Not required')).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByText(/Upload Completion Proof/i)).toBeNull();
    expect(screen.queryByText(/Registration Screenshot/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/Work Title/i), {
      target: { value: 'Department Website Update' },
    });
    // Use 1-tap quick location chip
    fireEvent.click(screen.getByRole('button', { name: 'BCA Computer Lab 2' }));
    fireEvent.change(screen.getByLabelText(/Work Description/i), {
      target: { value: 'Updating faculty showcase and OD documentation portal pages.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 2: Both HOD and Faculty member cards are displayed; pick the HOD!
    await waitFor(() => {
      expect(screen.getByText('Dr. Vikram Sethi')).toBeInTheDocument();
      expect(screen.getByText('Dr. Meera Nair')).toBeInTheDocument();
      expect(screen.getByText('HOD')).toBeInTheDocument();
    });
    expect(container.querySelector('input[type="file"]')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /Dr\. Vikram Sethi/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Morning · 9–1' }));

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // Step 3: Confirmation card with HOD authority, "Proof not required" & Confirm -> Done
    await waitFor(() => {
      expect(screen.getByText('Department Website Update')).toBeInTheDocument();
      expect(screen.getByText(/Dr\. Vikram Sethi \(HOD\)/i)).toBeInTheDocument();
      expect(screen.getByText('Proof not required')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    });

    const callArg = mockMutateAsync.mock.calls[0]?.[0];
    expect(callArg.payload.odType).toBe('internal_department_work');
    expect(callArg.payload.internalWorkType).toBe('Technical Work');
    expect(callArg.payload.workTitle).toBe('Department Website Update');
    expect(callArg.payload.workLocation).toBe('BCA Computer Lab 2');
    expect(callArg.payload.assignedFacultyId).toBe(TEST_USERS.hod.uid);
    expect(callArg.payload.durationType).toBe('half_day_morning');
    expect(callArg.payload.attachments).toBeUndefined();

    await waitFor(() => {
      expect(screen.getByText('Done')).toBeInTheDocument();
    });
  });
});
