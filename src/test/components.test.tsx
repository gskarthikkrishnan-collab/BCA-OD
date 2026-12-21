import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Home, FileText, QrCode } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { MorphingButton } from '@/components/ui/MorphingButton';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { ApprovalTimeline } from '@/components/od/ApprovalTimeline';
import { RequestCard } from '@/components/od/RequestCard';
import { FloatingNavbar } from '@/components/layout/FloatingNavbar';
import { QrScannerPanel } from '@/components/od/QrScannerPanel';
import { QuickOdLauncher } from '@/components/od/QuickOdLauncher';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { TEST_REQUESTS } from './fixtures';

describe('UI, Motion & Scanner Components', () => {
  it('renders semantic status badges cleanly', () => {
    const { rerender } = render(<StatusBadge status="approved" />);
    expect(screen.getByText('Fully Approved / Completed')).toBeInTheDocument();

    rerender(<StatusBadge status="partially_approved" />);
    expect(screen.getByText('Partially Approved')).toBeInTheDocument();

    rerender(<StatusBadge status="pending_faculty" />);
    expect(screen.getByText('Pending Approval')).toBeInTheDocument();

    rerender(<StatusBadge status="rejected_by_faculty" />);
    expect(screen.getByText('Rejected (Staff)')).toBeInTheDocument();
  });

  it('morphs button label across idle, loading, and success states', async () => {
    const { rerender } = render(
      <MorphingButton
        status="idle"
        idleLabel="Confirm"
        loadingLabel="Processing..."
        successLabel="Done"
        successVariant="surface"
      />,
    );
    expect(screen.getByText('Confirm')).toBeInTheDocument();

    rerender(
      <MorphingButton
        status="loading"
        idleLabel="Confirm"
        loadingLabel="Processing..."
        successLabel="Done"
        successVariant="surface"
      />,
    );
    await waitFor(() => expect(screen.getByText('Processing...')).toBeInTheDocument());

    rerender(
      <MorphingButton
        status="success"
        idleLabel="Confirm"
        loadingLabel="Processing..."
        successLabel="Done"
        successVariant="surface"
      />,
    );
    await waitFor(() => expect(screen.getByText('Done')).toBeInTheDocument());
  });

  it('triggers upward sweep overlay when SurfaceGlowCard transitions to approved', async () => {
    const { container, rerender } = render(
      <SurfaceGlowCard tone="processing">
        <span>Submitting</span>
      </SurfaceGlowCard>,
    );
    expect(container.querySelector('[data-sweep-layer]')).toBeNull();

    rerender(
      <SurfaceGlowCard tone="approved">
        <span>Submitted</span>
      </SurfaceGlowCard>,
    );

    await waitFor(() => {
      expect(container.querySelector('[data-sweep-layer]')).not.toBeNull();
    });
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
    expect(screen.getByText('Initial Approval (Staff / HOD)')).toBeInTheDocument();
    expect(screen.getByText('Event Completion Confirmation')).toBeInTheDocument();
    expect(screen.getByText('Fully Approved / Completed')).toBeInTheDocument();
  });

  it('renders floating pill navigation cleanly with accessible links and active state', () => {
    render(
      <MemoryRouter initialEntries={['/scan']}>
        <FloatingNavbar
          compactMobile={false}
          items={[
            { to: '/faculty', label: 'Review', icon: Home, end: true },
            { to: '/scan', label: 'Scan', icon: QrCode },
            { to: '/notifications', label: 'Alerts', icon: FileText },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Scan' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Scan')).toBeInTheDocument();
  });

  it('renders camera QR scanner controls and image fallback', () => {
    render(<QrScannerPanel onDetected={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Start Camera Scanner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan QR Image/i })).toBeInTheDocument();
  });

  it('renders liquid glass three-category OD launcher and transitions to Internal Work & Sports options', async () => {
    const onSelectInternalWork = vi.fn();
    const onSelectSportsActivity = vi.fn();
    render(
      <QuickOdLauncher
        open
        onClose={vi.fn()}
        onSelectCategory={vi.fn()}
        onSelectInternalWork={onSelectInternalWork}
        onSelectSportsActivity={onSelectSportsActivity}
      />,
    );

    expect(screen.getByText('Event Participation OD')).toBeInTheDocument();
    expect(screen.getByText('Internal Department Work OD')).toBeInTheDocument();
    expect(screen.getByText('Sports OD')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Internal Department Work OD'));

    await waitFor(() => {
      expect(screen.getByText('Event Coordination')).toBeInTheDocument();
      expect(screen.getByText('Technical Work')).toBeInTheDocument();
      expect(screen.getByText('Lab Work')).toBeInTheDocument();
      expect(screen.getByText('Department Volunteering')).toBeInTheDocument();
      expect(screen.getByText('Documentation Work')).toBeInTheDocument();
      expect(screen.getByText('Event Preparation')).toBeInTheDocument();
      expect(screen.getByText('Faculty-Assigned Work')).toBeInTheDocument();
      expect(screen.getByText('Other Department Work')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Technical Work'));
    expect(onSelectInternalWork).toHaveBeenCalledWith('Technical Work');

    // Return to category selector and open Sports OD options
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    await waitFor(() => {
      expect(screen.getByText('Sports OD')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Sports OD'));
    await waitFor(() => {
      expect(screen.getByText('Sports Practice')).toBeInTheDocument();
      expect(screen.getByText('Inter-College Tournament')).toBeInTheDocument();
      expect(screen.getByText('Sports Selection / Trials')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Inter-College Tournament'));
    expect(onSelectSportsActivity).toHaveBeenCalledWith('Inter-College Tournament');
  });

  it('displays Sports OD card with trophy icon, sport, level, completion status, and zero-proof practice mode', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <RequestCard request={TEST_REQUESTS.sportsOutsideApproved} defaultExpanded />
      </MemoryRouter>,
    );

    expect(container.querySelector('.lucide-trophy')).not.toBeNull();
    expect(screen.getByText('Sports OD')).toBeInTheDocument();
    expect(screen.getByText('Cricket')).toBeInTheDocument();
    expect(screen.getByText('Inter-College')).toBeInTheDocument();
    expect(screen.getAllByText('Completion Pending').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(TEST_REQUESTS.sportsOutsideApproved.activityName!)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <RequestCard request={TEST_REQUESTS.sportsInsidePractice} defaultExpanded />
      </MemoryRouter>,
    );
    expect(screen.getByText('Proof not required')).toBeInTheDocument();
    expect(screen.queryByText('Completion Pending')).toBeNull();
  });

  it('displays Internal Department Work OD cards with required fields and no completion proof prompts', () => {
    render(
      <MemoryRouter>
        <RequestCard request={TEST_REQUESTS.internalApproved} defaultExpanded />
      </MemoryRouter>,
    );

    expect(screen.getByText('Internal OD')).toBeInTheDocument();
    expect(screen.getByText('Technical Work')).toBeInTheDocument();
    expect(screen.getByText(TEST_REQUESTS.internalApproved.workTitle!)).toBeInTheDocument();
    expect(screen.getByText('Dr. Meera Nair')).toBeInTheDocument();
    expect(screen.getByText('Fully Approved / Completed')).toBeInTheDocument();
    expect(screen.getByText('Proof not required')).toBeInTheDocument();

    expect(screen.queryByText(/Upload Completion Proof/i)).toBeNull();
    expect(screen.queryByText(/Certificate Pending/i)).toBeNull();
    expect(screen.queryByText(/Proof Overdue/i)).toBeNull();
    expect(screen.queryByText(/Certificate Verification/i)).toBeNull();
  });

  it('renders the BrandLogo SVG with accessible label', () => {
    render(<BrandLogo className="h-9 w-9" />);

    const logo = screen.getByRole('img', { name: /Digital OD logo/i });
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveClass('h-9', 'w-9');
  });

  it('shows Awaiting Event Completion Confirmation for partially approved ODs and hides student certificate upload', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <RequestCard
          request={{ ...TEST_REQUESTS.approved, status: 'partially_approved' }}
          onTrack={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Partially Approved')).toBeInTheDocument();
    expect(screen.getByText('Awaiting Event Completion Confirmation')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Certificate/i })).toBeNull();

    rerender(
      <MemoryRouter>
        <RequestCard
          request={{
            ...TEST_REQUESTS.approved,
            completionStatus: 'submitted',
            completionAttachments: [
              {
                id: 'cert_1',
                name: 'hackathon-certificate.pdf',
                type: 'certificate',
                mimeType: 'application/pdf',
                sizeBytes: 24500,
                storagePath: 'digital-od/stu/cert.pdf',
                downloadUrl: 'https://res.cloudinary.com/demo/raw/upload/cert.pdf',
                uploadedAt: '2026-12-08T12:00:00.000Z',
              },
            ],
          }}
          showStudent
          defaultExpanded
          onTrack={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Certificate Submitted')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View details/i }));

    await waitFor(() => {
      expect(screen.getByText('Participation Certificates')).toBeInTheDocument();
      expect(screen.getByText('hackathon-certificate.pdf')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
    });
  });
});
