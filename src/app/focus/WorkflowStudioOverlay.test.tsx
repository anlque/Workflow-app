import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { Dialog } from '@/shared';

import { WorkflowStudioOverlay } from './WorkflowStudioOverlay';

describe('WorkflowStudioOverlay', () => {
  test('is inert while closed and focuses the region when opened', () => {
    const onClose = vi.fn();
    const { container, rerender } = render(
      <WorkflowStudioOverlay
        open={false}
        reducedMotion={false}
        onClose={onClose}
      >
        <button type="button">Studio action</button>
      </WorkflowStudioOverlay>,
    );

    const overlay = container.querySelector('.workflow-studio-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay).toHaveAttribute('inert');
    expect(overlay).toHaveAttribute('aria-hidden', 'true');

    rerender(
      <WorkflowStudioOverlay open reducedMotion={false} onClose={onClose}>
        <button type="button">Studio action</button>
      </WorkflowStudioOverlay>,
    );
    expect(
      screen.getByRole('region', { name: 'Workflow Studio' }),
    ).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Close Workflow Studio' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Active session summary')).toBeNull();
    expect(overlay).not.toHaveAttribute('inert');
    expect(overlay).toHaveAttribute('data-reduced-motion', 'false');
  });

  test('closes on Escape without rendering persistent overlay chrome', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <WorkflowStudioOverlay open reducedMotion onClose={onClose}>
        <p>Studio content</p>
      </WorkflowStudioOverlay>,
    );

    expect(screen.queryByLabelText('Active session summary')).toBeNull();
    expect(
      screen.getByRole('region', { name: 'Workflow Studio' }),
    ).toHaveAttribute('data-reduced-motion', 'true');

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  test('leaves Escape from a nested Studio dialog to that dialog', () => {
    const onClose = vi.fn();
    const onDialogCancel = vi.fn();
    render(
      <WorkflowStudioOverlay open reducedMotion={false} onClose={onClose}>
        <Dialog open title="Nested dialog" onCancel={onDialogCancel}>
          <button type="button">Nested action</button>
        </Dialog>
      </WorkflowStudioOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Nested dialog' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Nested action' }), {
      key: 'Escape',
    });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onDialogCancel).toHaveBeenCalledOnce();
  });

  test('offers Return to Focus when Studio content fails', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const Broken = () => {
      throw new Error('Studio chunk failed.');
    };

    render(
      <WorkflowStudioOverlay open reducedMotion={false} onClose={onClose}>
        <Broken />
      </WorkflowStudioOverlay>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Studio chunk failed.');
    await user.click(screen.getByRole('button', { name: 'Return to Focus' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
