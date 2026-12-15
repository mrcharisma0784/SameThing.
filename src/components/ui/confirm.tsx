import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Request = { message: string; action: string; resolve: (ok: boolean) => void };
let open: ((request: Request) => void) | null = null;

/** Site-styled replacement for window.confirm(). Needs <ConfirmHost /> at the root. */
export function confirmDialog(message: string, action = "Continue"): Promise<boolean> {
  return new Promise((resolve) => {
    if (!open) return resolve(false);
    open({ message, action, resolve });
  });
}

export function ConfirmHost() {
  const [request, setRequest] = useState<Request | null>(null);
  useEffect(() => {
    open = (next) =>
      setRequest((previous) => {
        previous?.resolve(false);
        return next;
      });
    return () => {
      open = null;
    };
  }, []);
  const close = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };
  return (
    <AlertDialog open={request !== null} onOpenChange={(next) => !next && close(false)}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-3xl sm:max-w-sm">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl font-normal">
            Are you sure?
          </AlertDialogTitle>
          <AlertDialogDescription>{request?.message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
          <AlertDialogAction className="rounded-full" onClick={() => close(true)}>
            {request?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
