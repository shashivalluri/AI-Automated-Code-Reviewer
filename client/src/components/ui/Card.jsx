import { cn } from "../../lib/utils";

export const Card = ({ className, ...props }) => (
  <div className={cn("rounded-lg border bg-card text-card-foreground shadow-soft", className)} {...props} />
);
