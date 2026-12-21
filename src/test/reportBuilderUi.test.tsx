import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { StudentMultiSelector } from '@/components/reports/StudentMultiSelector';
import { ReportsPage } from '@/pages/shared/ReportsPage';
import { BUILTIN_REPORT_TEMPLATES, buildDefaultColumnsForDataset } from '@/lib/reporting/reportCatalog';
import { assertUserCanRunReportConfig } from '@/lib/reporting/reportAuthorization';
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

describe('Report Builder UI (Staff Universal Builder)', () => {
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

  it('renders HOD Universal Report Builder across 3 calm steps with templates, scope, preview & downloads', () => {
    mockCurrentUser = TEST_USERS.hod;
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReportsPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Step 1: Scope & Filters
    expect(screen.getByText('Universal Report Builder')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entire Department' })).toBeInTheDocument();
    expect(screen.getByText('Class & Dept Stats')).toBeInTheDocument();

    // Step 2: Template & Columns
    fireEvent.click(screen.getByRole('tab', { name: /Template & Columns/i }));
    expect(
      screen.getAllByText('Student Achievement File (All Academic Periods)').length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText('AASC ISO F16 — Students Co-curricular Activities'),
    ).toBeInTheDocument();

    // Step 3: Preview & Export
    fireEvent.click(screen.getByRole('tab', { name: /Preview & Export/i }));
    expect(screen.getByRole('button', { name: /Download Blank Template/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate & Download Report/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save Preset/i })).toBeInTheDocument();
  });

  it('blocks students from generating reports in reportAuthorization', () => {
    const tpl = BUILTIN_REPORT_TEMPLATES[0]!;
    expect(() =>
      assertUserCanRunReportConfig(
        TEST_USERS.student,
        {
          dataset: 'all_od',
          scope: { mode: 'self', departmentId: TEST_USERS.student.departmentId },
          columns: buildDefaultColumnsForDataset('all_od', tpl),
          sortBy: 'odDate',
          sortDirection: 'desc',
          grouping: 'none',
          sheetMode: 'consolidated',
          includeSerialNumbers: true,
          dateFormat: 'DD/MM/YYYY',
          includeProofLinks: true,
          templateId: tpl.id,
          format: 'xlsx',
        },
        tpl,
      ),
    ).toThrow('Report generation is available to authorized staff only.');
  });
});
