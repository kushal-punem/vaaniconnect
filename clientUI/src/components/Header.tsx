function Header() {
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">VaaniConnect</h1>
          <p className="text-sm text-gray-500">
            Voice-first healthcare data entry
          </p>
        </div>

        <div className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600">
          Prototype demo
        </div>
      </div>
    </header>
  );
}

export default Header;
