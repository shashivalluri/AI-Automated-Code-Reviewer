import { ChevronDown, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "./Button";
import { cn } from "../../lib/utils";

export const CollapsibleSection = ({ title, icon: Icon, children, copyText }) => {
  const [open, setOpen] = useState(true);

  const copy = async (event) => {
    event.stopPropagation();
    await navigator.clipboard.writeText(copyText || "");
    toast.success("Copied");
  };

  return (
    <section className="rounded-lg border bg-card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          {Icon ? <Icon className="h-4 w-4 shrink-0 text-primary" /> : null}
          <span className="truncate">{title}</span>
        </span>
        <span className="flex items-center gap-2">
          {copyText ? (
            <Button aria-label={`Copy ${title}`} variant="ghost" size="icon" onClick={copy}>
              <Copy className="h-4 w-4" />
            </Button>
          ) : null}
          <ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} />
        </span>
      </button>
      {open ? <div className="border-t px-4 py-4 text-sm text-muted-foreground">{children}</div> : null}
    </section>
  );
};
