type SuggestionContainerProps = {
  samples: string[];
};

function SuggestionContainer({ samples }: SuggestionContainerProps) {
  return (
    <div className="self-start rounded-2xl border border-[#C5E6D3] bg-white p-5 shadow-sm">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-[#214D3B] mt-3">
          Try an example
        </h2>

        <p className="mt-1 text-sm text-[#5F7466]">
          Test the form using sample sentences.
        </p>
      </div>

      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#5F7466]">
          Sample sentences
        </p>

        <div className="space-y-3">
          {samples.map((sample, index) => (
            <button
              key={index}
              type="button"
              className="w-full rounded-xl border border-[#C5E6D3] bg-[#F7FBF8] p-3 text-left text-sm text-[#345C46] transition hover:border-[#48775B] hover:bg-[#E7F2EA]"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default SuggestionContainer;