import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import React from "react";

/**
 * One button shape for the whole app.
 *
 * `primary` is the accent — exactly one per screen, the thing you are
 * meant to do next. `brand` is the blue used for identity and for the
 * user's own content. Everything else steps back.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)]",
    "font-semibold cursor-pointer select-none",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-[var(--motion-fast)] ease-[var(--ease)]",
    "active:scale-[0.98]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-app)]",
    "disabled:pointer-events-none disabled:opacity-55 disabled:shadow-none",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--accent)] text-[var(--ink-on-accent)] shadow-[var(--shadow-sm)] hover:bg-[var(--accent-strong)]",
        brand:
          "bg-[var(--brand)] text-[var(--ink-on-brand)] shadow-[var(--shadow-sm)] hover:bg-[var(--brand-strong)]",
        secondary:
          "border border-[var(--line-strong)] bg-[var(--surface-1)] text-[var(--ink)] shadow-[var(--shadow-xs)] hover:bg-[var(--surface-2)] hover:border-[var(--ink-subtle)]",
        selected:
          "border border-[var(--brand)] bg-[var(--brand-subtle)] text-[var(--brand)] shadow-[var(--shadow-xs)] hover:bg-[var(--brand-subtle)] hover:border-[var(--brand-strong)]",
        ghost:
          "text-[var(--ink-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)]",
        subtle:
          "bg-[var(--surface-3)] text-[var(--ink)] hover:bg-[var(--surface-inset)]",
        danger:
          "bg-[var(--danger-subtle)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white",
      },
      size: {
        xs: "h-7 px-2.5 text-xs",
        sm: "h-8 px-3 text-[0.8125rem]",
        default: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-[0.9375rem]",
        icon: "size-9 rounded-[var(--radius-sm)]",
        iconSm: "size-8 rounded-[var(--radius-xs)]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      children,
      disabled,
      ...props
    },
    ref,
  ) => {
    const classes = buttonVariants({ variant, size, className });
    const spinner = (
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin"
      />
    );

    // `asChild` hands the child to a slot that clones it, and the slot
    // takes exactly one element. The spinner is a second child, so it
    // only exists on a real <button> — the slot keeps the child's own
    // children (an icon and a label, say) exactly as they are.
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} aria-busy={loading || undefined} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button
        className={classes}
        ref={ref}
        disabled={loading || disabled}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && spinner}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
