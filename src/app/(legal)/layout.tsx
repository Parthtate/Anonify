import Link from 'next/link';
import { SiteHeader, headerOutlineClass } from '@/components/site-header';
import { Button } from '@/components/ui/button';

/**
 * Shared shell for Terms and Privacy. Element styles are applied from here with child
 * selectors so each page stays plain semantic HTML — the typography plugin is not
 * installed and is not worth adding for two documents.
 */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <SiteHeader>
        <Button asChild variant="outline" size="sm" className={headerOutlineClass}>
          <Link href="/sign-up">Get your own inbox</Link>
        </Button>
      </SiteHeader>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 md:px-6 md:py-14">
        <article
          className="
            text-[15px] leading-relaxed text-stone-700
            [&_h1]:font-display [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-stone-900 [&_h1]:md:text-4xl
            [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-stone-900
            [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-stone-900
            [&_p]:mt-3
            [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5
            [&_li]:pl-1
            [&_a]:font-medium [&_a]:text-olive [&_a]:underline [&_a]:underline-offset-2
            [&_strong]:font-semibold [&_strong]:text-stone-900
            [&_table]:mt-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm
            [&_th]:border-b [&_th]:border-leaf [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-semibold [&_th]:text-stone-900
            [&_td]:border-b [&_td]:border-leaf/60 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top
          "
        >
          {children}
        </article>
        <nav className="mt-12 flex gap-4 border-t border-leaf pt-6 text-sm">
          <Link href="/" className="text-stone-600 hover:text-olive">
            Home
          </Link>
          <Link href="/terms" className="text-stone-600 hover:text-olive">
            Terms
          </Link>
          <Link href="/privacy" className="text-stone-600 hover:text-olive">
            Privacy
          </Link>
        </nav>
      </main>
    </div>
  );
}
