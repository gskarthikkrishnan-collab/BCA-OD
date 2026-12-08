import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Home, FileText, QrCode } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { MorphingButton } from '@/components/ui/MorphingButton';
import { ApprovalTimeline } from '@/components/od/ApprovalTimeline';
import { RequestCard } from '@/components/od/RequestCard';
import { FloatingNavbar } from '@/components/layout/FloatingNavbar';
import { QrScannerPanel } from '@/components/od/QrScannerPanel';
import { QuickOdLauncher } from '@/components/od/QuickOdLauncher';
import { TEST_REQUESTS } from './fixtures';

describe('UI, Motion & Scanner Components', () => {
  it('renders semantic status badges cleanly', () => {
    const { rerender } = render(<StatusBadge status="approved" />);
    expect(screen.getByText('Approved')).toBeInTheDocument();

    rerender(<StatusBadge status="pending_hod" />);
    expect(screen.getByText('Pending HOD')).toBeInTheDocument();

    rerender(<StatusBadge status="rejected_by_faculty" />);
    expect(screen.getByText('Rejected (Faculty)')).toBeInTheDocument();
  });

  it('morphs button label across idle, loading, and success states', async () => {
    const { rerender } = render(
      <MorphingButton status="idle" idleLabel="Confirm" loadingLabel="Processing..." successLabel="Done" />,
    );
    expect(screen.getByText('Confirm')).toBeInTheDocument();

    rerender(
      <MorphingButton status="loading" idleLabel="Confirm" loadingLabel="Processing..." successLabel="Done" />,
    );
    await waitFor(() => expect(screen.getByText('Processing...')).toBeInTheDocument());

    rerender(
      <MorphingButton status="success" idleLabel="Confirm" loadingLabel="Processing..." successLabel="Done" />,
    );
    await waitFor(() => expect(screen.getByText('Done')).toBeInTheDocument());
  });

  it('renders request card details and rejection reason when rejected', () => {
    render(
      <MemoryRouter>
        <RequestCard request={TEST_REQUESTS.rejectedFaculty} />
      </MemoryRouter>,
    );
    expect(screen.getByText(TEST_REQUESTS.rejectedFaculty.eventName)).toBeInTheDocument();
    expect(screen.getByText(/DBMS Lab Mid-Term/i)).toBeInTheDocument();
  });

  it('renders full approval timeline stages', () => {
    render(<ApprovalTimeline request={TEST_REQUESTS.approved} />);
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('Faculty Review')).toBeInTheDocument();
    expect(screen.getByText('HOD Review')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
  });

  it('renders floating pill navigation with active expanded label including Staff Scan tab', () => {
    render(
      <MemoryRouter initialEntries={['/scan']}>
        <FloatingNavbar
          items={[
            { to: '/faculty', label: 'Review', icon: Home, end: true },
            { to: '/scan', label: 'Scan', icon: QrCode },
            { to: '/notifications', label: 'Alerts', icon: FileText },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Scan')).toBeInTheDocument();
    expect(screen.queryByText('Review')).not.toBeInTheDocument();
  });

  it('renders camera QR scanner controls and image fallback', () => {
    render(<QrScannerPanel onDetected={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Start Camera Scanner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan QR Image/i })).toBeInTheDocument();
  });

  it('renders liquid glass quick OD launcher items when opened', () => {
    render(
      <QuickOdLauncher open onClose={vi.fn()} onSelectCategory={vi.fn()} />,
    );
    expect(screen.getByText('Hackathon')).toBeInTheDocument();
    expect(screen.getByText('Workshop')).toBeInTheDocument();
    expect(screen.getByText('Custom OD')).toBeInTheDocument();
  });
});
