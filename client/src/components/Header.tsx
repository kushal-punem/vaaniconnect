function Header() {
  return (
    <header className="border-b border-[#C5E6D3] bg-[#E7F2EA]">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <div>
          <h1 className="text-2xl font-bold text-[#214D3B]">VaaniConnect</h1>
          <p className="text-sm text-[#5F7466]">
            Voice-first healthcare data entry
          </p>
        </div>

        <div className="rounded-full bg-[#C5E6D3] px-3 py-1.5 text-xs font-medium text-[#345C46]">
          Prototype demo
        </div>
      </div>
    </header>
  );
}

export default Header;
