"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

export function AlertDialog({
  open,
  onClose,
  title,
  message,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button onClick={onClose}>OK</Button>
      }
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}
