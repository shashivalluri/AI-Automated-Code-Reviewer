import { cloneElement } from "react";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:opacity-90",
        secondary: "bg-muted text-foreground hover:bg-muted/80",
        ghost: "hover:bg-muted",
        outline: "border bg-transparent hover:bg-muted",
        destructive: "bg-destructive text-white hover:opacity-90"
      },
      size: {
        default: "h-10 px-4",
        icon: "h-10 w-10 px-0",
        sm: "h-8 px-3 text-xs"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

export const Button = ({ asChild = false, className, variant, size, children, ...props }) => {
  const classes = cn(buttonVariants({ variant, size, className }));

  if (asChild && children) {
    return cloneElement(children, {
      className: cn(classes, children.props.className),
      ...props
    });
  }

  return (
    <button className={classes} {...props}>
      {children}
    </button>
  );
};
