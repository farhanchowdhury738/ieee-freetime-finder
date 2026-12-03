
export default function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-slate-950 text-gray-300">
      <div className="mx-auto max-w-7xl px-6 py-3 lg:px-8">

        {/* Organization Section */}
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-white">
            Organization
          </h3>

          <p className="text-sm leading-5 text-gray-400">
            IEEE Student Branch
            <br />
            American International University-Bangladesh
          </p>
        </div>

        {/* Bottom Footer */}
        <div className="mt-3 border-t border-gray-800 pt-3">
          <div className="flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">

            <p className="text-xs text-gray-500">
              © {new Date().getFullYear()} FreeTime Finder. All rights reserved.
            </p>

            <p className="text-xs text-gray-500">
              Developed for IEEE AIUB Student Branch
            </p>

          </div>
        </div>

      </div>
    </footer>
  );
}
