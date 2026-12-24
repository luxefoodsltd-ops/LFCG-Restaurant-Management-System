"use client";

import type { ReactNode } from "react";
import { Save } from "lucide-react";
import { Button } from "./button";
import { useToast } from "@/components/providers/toast-provider";

export function SettingsForm({
  children,
  className,
  savedMessage = "Settings saved.",
  onSubmit,
}: {
  children: ReactNode;
  className?: string;
  savedMessage?: string;
  onSubmit?: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (onSubmit) {
          void onSubmit();
          return;
        }
        toast(savedMessage);
      }}
    >
      {children}
    </form>
  );
}

export function SaveButton({
  label = "Save changes",
  showIcon = true,
  className,
  disabled,
}: {
  label?: string;
  showIcon?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Button type="submit" className={className} disabled={disabled}>
      {showIcon ? <Save className="h-4 w-4" /> : null}
      {label}
    </Button>
  );
}
