import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">404</p>
        <h1 className="mt-2 text-xl font-semibold text-foreground">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page or shared resume link you requested does not exist or is no longer available.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/documents"
            className="rounded-full bg-primary px-5 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            Open Workspace
          </Link>
          <Link
            href="/"
            className="rounded-full border border-border bg-background px-5 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}