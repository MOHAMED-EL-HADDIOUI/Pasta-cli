import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={
          "field h-10 " +
          (props["aria-invalid"] ? "field-invalid " : "") +
          (className ? `${className}` : "")
        }
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
