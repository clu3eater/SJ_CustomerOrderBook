import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { Note } from './layout';

/** The owner's backup line (BAK-4): quiet when all is well, a warning when not. */
export function BackupNote({ line }: { line: { ok: boolean; text: string } | null }) {
  if (!line) return null;
  return line.ok ? (
    <p className="flex items-center gap-2 text-small text-ink-2">
      <ShieldCheck aria-hidden className="size-4 text-success" strokeWidth={1.5} />
      {line.text}
    </p>
  ) : (
    <Note icon={ShieldAlert} tone="danger">
      <a href="#settings" className="underline underline-offset-2">
        {line.text}
      </a>
    </Note>
  );
}
