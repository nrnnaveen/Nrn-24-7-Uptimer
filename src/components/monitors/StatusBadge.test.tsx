import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from '@/components/monitors/StatusBadge';

describe('StatusBadge', () => {
  it('renders correct status labels', () => {
    const { rerender } = render(<StatusBadge status="up" />);
    expect(screen.getByText('Operational')).toBeInTheDocument();

    rerender(<StatusBadge status="down" />);
    expect(screen.getByText('Down')).toBeInTheDocument();

    rerender(<StatusBadge status="pending" />);
    expect(screen.getByText('Pending')).toBeInTheDocument();

    rerender(<StatusBadge status="paused" />);
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });
});
