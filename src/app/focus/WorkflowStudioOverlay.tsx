import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';

import { Button } from '@/shared';

type ContentBoundaryProps = Readonly<{
  children: ReactNode;
  onClose(): void;
}>;
type ContentBoundaryState = Readonly<{ error: string | null }>;

class StudioContentBoundary extends Component<
  ContentBoundaryProps,
  ContentBoundaryState
> {
  public override state: ContentBoundaryState = { error: null };

  public static getDerivedStateFromError(cause: unknown): ContentBoundaryState {
    return {
      error: cause instanceof Error ? cause.message : 'Workflow Studio failed.',
    };
  }

  public override componentDidCatch(): void {
    // The visible alert is the recoverable document-local boundary.
  }

  public override render(): ReactNode {
    return this.state.error === null ? (
      this.props.children
    ) : (
      <div className="workflow-studio-overlay__fallback">
        <p className="feedback feedback--error" role="alert">
          {this.state.error}
        </p>
        <Button variant="secondary" onClick={this.props.onClose}>
          Return to Focus
        </Button>
      </div>
    );
  }
}

export type WorkflowStudioOverlayProps = Readonly<{
  open: boolean;
  reducedMotion: boolean;
  onClose(): void;
  children: ReactNode;
}>;

export function WorkflowStudioOverlay({
  open,
  reducedMotion,
  onClose,
  children,
}: WorkflowStudioOverlayProps) {
  const overlayRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) overlayRef.current?.focus();
  }, [open]);

  return (
    <section
      ref={overlayRef}
      className="workflow-studio-overlay"
      role="region"
      aria-label="Workflow Studio"
      tabIndex={-1}
      aria-hidden={open ? undefined : true}
      inert={open ? undefined : true}
      data-open={open ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          if (
            event.target instanceof Element &&
            event.target.closest('dialog[open]') !== null
          ) {
            return;
          }
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="workflow-studio-overlay__content">
        <StudioContentBoundary onClose={onClose}>
          <Suspense fallback={<p role="status">Loading Workflow Studio…</p>}>
            {children}
          </Suspense>
        </StudioContentBoundary>
      </div>
    </section>
  );
}
