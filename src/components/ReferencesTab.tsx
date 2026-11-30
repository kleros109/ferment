import { useState } from 'react';
import { ExternalLink, Play, FileText } from 'lucide-react';
import { REFERENCES_DATA } from '../data/sourdoughData';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';

export function ReferencesTab() {
  const [activeVideoEmbed, setActiveVideoEmbed] = useState<string | null>(null);

  const youtubeVideos = REFERENCES_DATA.filter((r) => r.category === 'youtube');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
          Guides and references
        </h1>
        <p className="text-[15px] text-[var(--ink-muted)] mt-1 max-w-[65ch]">
          The Sourdough Journey and The Bread Code research, video masterclasses, and printable kitchen worksheets.
        </p>
      </div>

      {/* Video masterclasses */}
      <section className="space-y-4">
        <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
          Video masterclasses
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {youtubeVideos.map((ref) => {
            const isEmbedActive = activeVideoEmbed === ref.youtubeId;

            return (
              <Card key={ref.url} className="overflow-hidden flex flex-col justify-between">
                <div className="relative aspect-video bg-[var(--surface-subtle)] overflow-hidden">
                  {isEmbedActive && ref.youtubeId ? (
                    <iframe
                      src={`https://www.youtube.com/embed/${ref.youtubeId}?autoplay=1`}
                      title={ref.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <div className="relative w-full h-full group">
                      <img
                        src={`https://img.youtube.com/vi/${ref.youtubeId}/hqdefault.jpg`}
                        alt={ref.title}
                        className="w-full h-full object-cover transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center transition-colors duration-150 group-hover:bg-black/20">
                        <Button
                          type="button"
                          size="icon"
                          onClick={() => setActiveVideoEmbed(ref.youtubeId || null)}
                          className="w-12 h-12 rounded-full"
                          aria-label={`Play ${ref.title}`}
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[var(--ink-primary)] leading-snug">
                      {ref.title}
                    </h3>
                    <p className="text-[13px] text-[var(--ink-muted)]">{ref.author}</p>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-end">
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)] underline-offset-4 hover:underline"
                    >
                      <span>Watch on YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Publications and printable guides */}
      <section className="space-y-4">
        <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
          Publications and worksheets
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card className="p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                The Sourdough Journey official hub
              </h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[60ch]">
                Tom Cucuzza's fermentation guides, experiments, starter troubleshooting, and free downloadable PDFs at thesourdoughjourney.com.
              </p>
            </div>
            <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <a
                href="https://thesourdoughjourney.com/donate"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline"
              >
                Support research
              </a>
              <a href="https://thesourdoughjourney.com/" target="_blank" rel="noopener noreferrer">
                <Button type="button" size="sm" className="gap-1.5">
                  Visit site
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </a>
            </div>
          </Card>

          <Card className="p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Bulk fermentation guide PDF
              </h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[60ch]">
                Printable temperature lookup sheets, bulk fermentation rise tables, and cold-retard cooling curves for your kitchen binder.
              </p>
            </div>
            <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <span className="text-[13px] text-[var(--ink-muted)]">Free PDF download</span>
              <a
                href="https://thesourdoughjourney.com/wp-content/uploads/2024/01/The-Sourdough-Journey-Bulk-Fermentation-Guide-2024.pdf"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Open PDF
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </a>
            </div>
          </Card>

          <Card className="p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                The Sourdough Framework
              </h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[60ch]">
                Hendrik Kleinwächter's (The Bread Code) open-source book on room-temp water equilibrium, 8-12h starter % scheduling, and flour-protein ceilings.
              </p>
            </div>
            <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <a
                href="https://github.com/hendricius/the-sourdough-framework"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline"
              >
                GitHub source
              </a>
              <a href="https://www.the-sourdough-framework.com/" target="_blank" rel="noopener noreferrer">
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  Read book
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </a>
            </div>
          </Card>

          <Card className="p-5 sm:p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                The Bread Code
              </h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[60ch]">
                Hendrik Kleinwächter's home for The Sourdough Framework and the Fermentation Table behind this app's bulk fermentation guidance, at the-bread-code.io.
              </p>
            </div>
            <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <span className="text-[13px] text-[var(--ink-muted)]">Fermentation Table source</span>
              <a href="https://the-bread-code.io" target="_blank" rel="noopener noreferrer">
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  Visit site
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </a>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
