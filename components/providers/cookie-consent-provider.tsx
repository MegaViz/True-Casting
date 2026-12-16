"use client";

/**
 * React context over lib/cookie-consent. Persistence is delegated to the lib
 * functions, which dispatch `cookieConsentChanged`/`cookieConsentCleared` window
 * events; this provider listens for those to sync context state.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import {
  type CookieConsent,
  getConsent,
  hasConsent,
  acceptAllCookies,
  rejectAllCookies,
  saveConsent,
  clearConsent,
} from "@/lib/cookie-consent";

interface CookieConsentContextType {
  consent: CookieConsent | null;
  hasUserConsented: boolean;
  isLoading: boolean;
  acceptAll: () => void;
  rejectAll: () => void;
  updateConsent: (consent: Partial<CookieConsent>) => void;
  resetConsent: () => void;
  isDialogOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
}

const CookieConsentContext = createContext<
  CookieConsentContextType | undefined
>(undefined);

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<CookieConsent | null>(null);
  const [hasUserConsented, setHasUserConsented] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const openDialog = useCallback(() => setIsDialogOpen(true), []);
  const closeDialog = useCallback(() => setIsDialogOpen(false), []);

  // Load consent on mount
  useEffect(() => {
    const loadConsent = () => {
      const storedConsent = getConsent();
      const consented = hasConsent();

      setConsent(storedConsent);
      setHasUserConsented(consented);
      setIsLoading(false);
    };

    loadConsent();

    // Listen for consent changes
    const handleConsentChange = (event: CustomEvent<CookieConsent>) => {
      setConsent(event.detail);
      setHasUserConsented(true);
    };

    const handleConsentCleared = () => {
      setConsent(null);
      setHasUserConsented(false);
    };

    window.addEventListener(
      "cookieConsentChanged",
      handleConsentChange as EventListener,
    );
    window.addEventListener("cookieConsentCleared", handleConsentCleared);
    // Footer / settings links reopen the preferences dialog through these events.
    const handleOpenDialog = () => setIsDialogOpen(true);
    const openEvents = [
      "openCookiePreferences",
      "openCookieBanner",
      "openCookieConsent",
    ];
    for (const name of openEvents) {
      window.addEventListener(name, handleOpenDialog);
    }

    return () => {
      for (const name of openEvents) {
        window.removeEventListener(name, handleOpenDialog);
      }
      window.removeEventListener(
        "cookieConsentChanged",
        handleConsentChange as EventListener,
      );
      window.removeEventListener("cookieConsentCleared", handleConsentCleared);
    };
  }, []);

  // Mutators call the lib helpers instead of setState directly: the lib
  // dispatches the window events handled above, which update this state.
  const acceptAll = useCallback(() => {
    acceptAllCookies();
    setIsDialogOpen(false);
  }, []);

  const rejectAll = useCallback(() => {
    rejectAllCookies();
    setIsDialogOpen(false);
  }, []);

  const updateConsent = useCallback((newConsent: Partial<CookieConsent>) => {
    saveConsent(newConsent);
    setIsDialogOpen(false);
  }, []);

  const resetConsent = useCallback(() => {
    clearConsent();
  }, []);

  return (
    <CookieConsentContext.Provider
      value={{
        consent,
        hasUserConsented,
        isLoading,
        acceptAll,
        rejectAll,
        updateConsent,
        resetConsent,
        isDialogOpen,
        openDialog,
        closeDialog,
      }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const context = useContext(CookieConsentContext);
  if (context === undefined) {
    throw new Error(
      "useCookieConsent must be used within a CookieConsentProvider",
    );
  }
  return context;
}
