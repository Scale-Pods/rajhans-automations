"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-[18px] font-extrabold">This view could not load</h1>
      <p className="mt-2 text-[13.5px] text-muted">Nothing was changed. Try again.</p>
      <button type="button" className="btn btn-primary mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
