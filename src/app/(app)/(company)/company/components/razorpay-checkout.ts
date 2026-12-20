import type { Checkout } from "@/lib/api/types";

type RazorpayResult = "submitted" | "dismissed" | "failed";
interface RazorpayInstance {
  open(): void;
  close(): void;
  on(event: "payment.failed", callback: () => void): void;
}
type Razorpay = new (options: Record<string, unknown>) => RazorpayInstance;
type CheckoutWindow = Window & { Razorpay?: Razorpay };

let loading: Promise<Razorpay> | undefined;
function loadRazorpay() {
  const browser = window as CheckoutWindow;
  if (browser.Razorpay) return Promise.resolve(browser.Razorpay);
  loading ??= new Promise<Razorpay>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    const timeout = window.setTimeout(failed, 10_000);
    function failed() {
      window.clearTimeout(timeout);
      script.remove();
      loading = undefined;
      reject(new Error("Razorpay checkout could not be loaded"));
    }
    script.onerror = failed;
    script.onload = () => {
      if (!browser.Razorpay) {
        failed();
        return;
      }
      window.clearTimeout(timeout);
      resolve(browser.Razorpay);
    };
    document.head.append(script);
  });
  return loading;
}

export async function openRazorpay(
  checkout: Checkout,
): Promise<RazorpayResult> {
  if (
    typeof checkout.keyId !== "string" ||
    !(
      typeof checkout.orderId === "string" ||
      typeof checkout.subscriptionId === "string"
    )
  )
    return "failed";
  const Constructor = await loadRazorpay();
  return new Promise((resolve) => {
    const session = new Constructor({
      key: checkout.keyId,
      name: checkout.name,
      description: checkout.description,
      ...(typeof checkout.subscriptionId === "string"
        ? { subscription_id: checkout.subscriptionId }
        : {
            order_id: checkout.orderId,
            amount: checkout.amount,
            currency: checkout.currency,
          }),
      handler: () => resolve("submitted"),
      modal: { ondismiss: () => resolve("dismissed") },
    });
    session.on("payment.failed", () => {
      resolve("failed");
      session.close();
    });
    session.open();
  });
}
