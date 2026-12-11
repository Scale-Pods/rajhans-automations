import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-[18px] font-extrabold">Record not found</h1>
      <p className="mt-2 text-[13.5px] text-muted">It may have been removed, or the link is wrong.</p>
      <Link href="/dashboard" className="btn btn-primary mt-4">Back to control tower</Link>
    </div>
  );
}
