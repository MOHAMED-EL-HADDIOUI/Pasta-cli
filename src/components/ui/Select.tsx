import React from "react";

// A chevron drawn inline so the control needs no wrapper element and no
// extra dependency — the native select keeps its own keyboard behaviour.
const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238a97a8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={
          "field h-10 cursor-pointer appearance-none bg-no-repeat pr-9 " +
          `background-position: right 0.65rem center; background-size: 1rem; background-image: ${CHEVRON}; ` +
          (props["aria-invalid"] ? "field-invalid " : "") +
          (className ? `${className}` : "")
        }
        {...props}
      />
    );
  },
);
Select.displayName = "Select";
