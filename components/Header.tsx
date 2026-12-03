import Link from "next/link";

export default function Header() {
  return (
    <header className="fixed top-0 left-0 z-50 w-full bg-[#092c45] text-white shadow-md">
      <div className="container flex items-center justify-between py-2.5">
        {/* Logo and Branding */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-white text-sm font-black text-[#00629b]">
            IEEE
          </div>

          <div>
            <div className="text-sm font-extrabold tracking-wide">
              FREE TIME FINDER
            </div>

            <div className="text-[9px] tracking-[.16em] text-sky-200">
              IEEE AIUB STUDENT BRANCH
            </div>
          </div>
        </Link>

        {/* Navigation */}
        <nav className="flex items-center gap-3 text-sm">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-2xl border border-white/20 px-3 py-1.5 text-white transition-colors duration-200 hover:bg-white hover:text-[#092c45] active:bg-white active:text-[#092c45]"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4m-5-4 5-5-5-5m5 5H3"
              />
            </svg>
            Sign In
          </Link>
        </nav>
      </div>
    </header>
  );
}
