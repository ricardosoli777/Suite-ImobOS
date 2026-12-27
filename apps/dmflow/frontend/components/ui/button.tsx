import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-w-0 max-w-full items-center justify-center gap-2 whitespace-normal rounded-[var(--radius)] text-center text-sm font-medium transition-colors [&>svg]:shrink-0 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:opacity-90",
        secondary: "bg-muted text-foreground hover:bg-muted/80",
        ghost: "hover:bg-muted",
        destructive: "bg-danger text-white hover:opacity-90",
      },
      size: {
        sm: "min-h-8 px-3 py-1.5",
        md: "min-h-10 px-4 py-2",
        lg: "min-h-12 px-6 py-3 text-base",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  help?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, help, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp data-help={help} className={cn(buttonVariants({ variant, size }), asChild && props.disabled ? "pointer-events-none" : undefined, className)} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
