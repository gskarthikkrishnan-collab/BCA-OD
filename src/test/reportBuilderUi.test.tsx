import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { StudentMultiSelector } from '@/components/reports/StudentMultiSelector';
import { ReportsPage } from '@/pages/shared/ReportsPage';
import { BUILTIN_REPORT_TEMPLATES } from '@/lib/reporting/reportCatalog';
import { TEST_REQUESTS, TEST_USERS } from './fixtures';
import type { UserProfile } from '@/types/domain';

let mockCurrentUser: UserProfile = TEST_USERS.hod;

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    loading: false,
    isConfigured: true,
  }),
}));

vi.mock('@/hooks/useOdRequests', () => ({
  useOdRequests: () => ({
    data: [
      TEST_REQUESTS.approved,
      TEST_REQUESTS.internalApproved,
      TEST_REQUESTS.sportsOutsideApproved,
    ],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useReports', () => ({
  useReportTemplates: () => ({ data: BUILTIN_REPORT_TEMPLATES }),
  useReportPresets: () => ({ data: [] }),
  useAuthorizedStudents: () => ({ data: [TEST_USERS.student] }),
  useReportExports: () => ({ data: [] }),
  useSaveReportTemplateMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteReportTemplateMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveReportPresetMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteReportPresetMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useGenerateReportMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe('Report Builder UI (Student My Reports & Staff Universal Builder)', () => {
  beforeEach(() => {
    mockCurrentUser = TEST_USERS.hod;
  });

  it('preserves selected students across paginated pages in StudentMultiSelector', () => {
    const manyStudents: UserProfile[] = Array.from({ length: 8 }, (_, idx) => ({
      ...TEST_USERS.student,
      uid: `stu_${idx + 1}`,
      name: `Student ${idx + 1}`,
      registerNumber: `24BCA00${idx + 1}`,
    }));

    const onChangeMultiple = vi.fn();
    render(
      <StudentMultiSelector
        mode="multiple_students"
        students={manyStudents}
        selectedIds={['stu_1']}
        onSelectSingle={vi.fn()}
        onChangeMultiple={onChangeMultiple}
      />,
    );

    expect(screen.getByText('Select Students (1 selected)')).toBeInTheDocument();
    expect(screen.getByText('Student 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next student page' }));
    expect(screen.getByText('Student 7')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Student 7/i }));
    expect(onChangeMultiple).toHaveBeenCalledWith(['stu_1', 'stu_7']);
  });

  it('renders HOD Universal Report Builder with official templates, department scope, preview & dual download actions', () => {
    mockCurrentUser = TEST_USERS.hod;
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReportsPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Universal Report Builder')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entire Department' })).toBeInTheDocument();
    expect(screen.getByText('Class & Dept Stats')).toBeInTheDocument();
    expect(screen.getAllByText('Student Achievement File — 2024–25 Odd').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('AASC ISO F16 — Students Co-curricular Activities')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Blank Template/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate & Download Report/i })).toBeInTheDocument();
  });

  it('restricts Student My Reports view from department scopes and statistical aggregates', () => {
    mockCurrentUser = TEST_USERS.student;
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReportsPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('My Reports')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entire Department' })).toBeNull();
    expect(screen.queryByText('Class & Dept Stats')).toBeNull();
    expect(screen.getByRole('button', { name: /Download Blank Template/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate & Download Report/i })).toBeInTheDocument();
  });
});
