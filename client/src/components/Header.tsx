function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#C5E6D3]/70 bg-[#E7F2EA]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-350 items-center px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <svg
            width="22"
            height="22"
            viewBox="0 0 22 22"
            className="block fill-[#214D3B]"
            aria-hidden="true"
          >
            <rect x="1" y="8" width="3" height="6" rx="1.5" />
            <rect x="6.3" y="4" width="3" height="14" rx="1.5" />
            <rect x="11.6" y="1" width="3" height="20" rx="1.5" />
            <rect x="16.9" y="6" width="3" height="10" rx="1.5" />
          </svg>

          <h1 className="m-0 text-xl font-bold leading-22px tracking-tight text-[#214D3B]">
            VaaniConnect
          </h1>
        </div>
      </div>
    </header>
  );
}

export default Header;