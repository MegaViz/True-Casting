// Shared theme surface for all authentication routes.
export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="relative min-h-dvh bg-background text-foreground transition-colors duration-200">
      {children}
    </div>
  );
}
