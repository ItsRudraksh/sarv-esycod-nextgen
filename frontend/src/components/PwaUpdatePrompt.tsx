import { useEffect } from "react";
import { toast } from "sonner";
import { useRegisterSW } from "virtual:pwa-register/react";

/**
 * Listens for service worker updates and offers a one-click reload toast.
 * Never interrupts an active batch form or e-signature session automatically.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      if (import.meta.env.DEV) {
        console.warn("PWA service worker registration skipped:", error);
      }
    },
  });

  useEffect(() => {
    if (!needRefresh) return;

    const toastId = toast.info("A new version of ESYCOD is ready", {
      description: "Reload when you're ready to get the latest updates.",
      duration: Infinity,
      action: {
        label: "Reload",
        onClick: () => {
          void updateServiceWorker(true);
        },
      },
      cancel: {
        label: "Later",
        onClick: () => setNeedRefresh(false),
      },
    });

    return () => {
      toast.dismiss(toastId);
    };
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
