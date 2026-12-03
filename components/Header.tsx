import Link from "next/link";
export default function Header() {
  return (
    <header className="bg-[#092c45] text-white">
      <div className="container flex items-center justify-between py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#00629b] font-black">
            IEEE
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-wide">
              FREE TIME FINDER
            </div>
            <div className="text-[10px] tracking-[.18em] text-sky-200">
              IEEE AIUB STUDENT BRANCH
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-3 text-sm">
          {/* <Link href="/" className="text-sky-100 hover:text-white">
            Submit Schedule
          </Link> */}
          <Link
            href="/admin"
            className="rounded-lg border border-white/20 px-3 py-2 hover:bg-white/10"
          >
            Admin
          </Link>
        </nav>

      </div>
    </header>
  );
}
