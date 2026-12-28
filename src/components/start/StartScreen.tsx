import { ImagePlus, Loader2 } from 'lucide-react';

const CARDS = [
  { title: 'Flying wing', note: 'MH60, servo slots', template: 'mh60-wing' },
  { title: 'Gear', note: '24 teeth, 10 mm bore', template: 'spur-gear' },
  { title: 'Screw-top jar', note: 'Threaded lid', template: 'threaded-container' },
  { title: 'Phone stand', note: 'Adjustable angle', template: 'phone-stand' },
];

interface StartScreenProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  onCreate: () => void;
  onTemplate: (id: string) => void;
  onImage: () => void;
  onSkip: () => void;
  busy: boolean;
  stage: string | null;
  error: string | null;
  notice: string | null;
}

/** Opening screen: one prompt box and a few examples that load instantly. */
export function StartScreen(props: StartScreenProps) {
  const { prompt, busy, stage, error, notice } = props;
  return (
    <div className="absolute inset-0 z-40 overflow-y-auto bg-[#f6f8fc] text-[#1b2333]">
      <main className="mx-auto flex min-h-full max-w-[900px] flex-col items-center justify-center gap-7 px-5 py-12">
        <p className="text-base font-bold text-[#1f55c4]">ModelForge</p>
        <h1 className="text-center text-3xl font-bold sm:text-5xl">What do you want to make?</h1>
        <p className="text-center text-[#4d586e]">Describe it in plain words. You can change the sizes later.</p>
        {notice && <p className="rounded-lg bg-[#e8eefb] px-4 py-2 text-center text-sm text-[#1b2333]">{notice}</p>}

        <form
          className="flex w-full max-w-[760px] flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            props.onCreate();
          }}
        >
          <input
            aria-label="Describe your part"
            value={prompt}
            onChange={(event) => props.onPromptChange(event.target.value)}
            placeholder="e.g. a 1.2 m wing with a 30 cm root chord"
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-[#b9c2d4] bg-white px-4 text-sm outline-none focus:border-[#1f55c4]"
          />
          <button
            type="submit"
            disabled={busy || !prompt.trim()}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1f55c4] px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Creating…' : 'Create model'}
          </button>
        </form>
        <div aria-live="polite" className="text-center text-sm">
          {busy && stage && <p className="text-[#4d586e]">{stage}</p>}
          {error && <p className="text-[#b42318]">{error}</p>}
        </div>

        <div className="grid w-full grid-cols-2 gap-3 md:grid-cols-4">
          {CARDS.map((card) => (
            <button
              key={card.template}
              type="button"
              disabled={busy}
              onClick={() => props.onTemplate(card.template)}
              className="min-h-[92px] rounded-2xl border border-[#d9dee8] bg-white p-4 text-left text-sm hover:border-[#1f55c4]"
            >
              <span className="block font-semibold">{card.title}</span>
              <span className="text-[#4d586e]">{card.note}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 text-sm text-[#1f55c4]">
          <button type="button" onClick={props.onImage} disabled={busy} className="flex min-h-[44px] items-center gap-2">
            <ImagePlus className="h-4 w-4" /> Start from a photo
          </button>
          <button type="button" onClick={props.onSkip} disabled={busy} className="min-h-[44px]">
            Open the editor
          </button>
        </div>
        <ol className="flex flex-wrap justify-center gap-8 text-sm text-[#4d586e]">
          <li>1. Describe</li>
          <li>2. Adjust sliders</li>
          <li>3. Download</li>
        </ol>
      </main>
    </div>
  );
}
