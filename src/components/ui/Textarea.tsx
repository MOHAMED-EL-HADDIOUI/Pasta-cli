import React from "react";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={
          "field py-2.5 leading-relaxed " +
          (props["aria-invalid"] ? "field-invalid " : "") +
          (className ? `${className}` : "")
        }
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";
