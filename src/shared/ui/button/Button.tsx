import {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> &
  Readonly<{
    children: ReactNode;
    pending?: boolean;
    pendingLabel?: ReactNode;
    variant?: ButtonVariant;
    buttonRef?: Ref<HTMLButtonElement>;
    iconOnly?: boolean;
  }>;

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === 'function') ref(value);
  else if (ref !== null && ref !== undefined) ref.current = value;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      pending = false,
      pendingLabel = 'Saving…',
      variant = 'secondary',
      className,
      disabled,
      buttonRef,
      iconOnly = false,
      type = 'button',
      ...props
    },
    forwardedRef,
  ) {
    const classes = [
      'button',
      `button--${variant}`,
      iconOnly && 'button--icon',
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        ref={(node) => {
          assignRef(buttonRef, node);
          assignRef(forwardedRef, node);
        }}
        {...props}
        type={type}
        className={classes}
        disabled={disabled === true || pending}
        aria-busy={pending || undefined}
      >
        {pending && !iconOnly ? pendingLabel : children}
      </button>
    );
  },
);
