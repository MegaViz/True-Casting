import "@tanstack/react-query";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** Short success message shown as a compact pill toast. Omit to suppress. */
      successToast?: string | ((data: unknown, variables: unknown) => string);
      /** Override the auto-derived error title shown on red error toasts (server errors). */
      errorToast?: string;
      /** Override the auto-derived title shown on yellow warning toasts (user input errors). */
      warningToast?: string;
      /** Set true to suppress the global success toast (e.g. delete/undo flows). */
      suppressSuccessToast?: boolean;
      /** Set true to suppress the global error/warning toast (use local handling instead). */
      suppressErrorToast?: boolean;
    };
  }
}
