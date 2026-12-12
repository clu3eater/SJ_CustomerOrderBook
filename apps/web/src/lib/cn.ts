import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Our type sizes, so tailwind-merge doesn't mistake `text-body` for a colour and drop it. */
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['title', 'figure', 'heading', 'body', 'input', 'label', 'small'] }],
    },
  },
});

/** Join class names; later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
