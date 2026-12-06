import { Img, Section, Text } from '@react-email/components';

const paper = '#EEF1E4';
const olive = '#51602E';
const serif = "'Playfair Display', Georgia, 'Times New Roman', serif";

/**
 * The same mark the site header shows: public/logo.png, in its original black, on
 * the olive tile. Mail clients cannot run CSS filters, so the artwork is used as-is
 * — which is also how SiteHeader renders it.
 *
 * The image needs an absolute URL, so the tile is drawn behind it and a blocked or
 * unreachable image degrades to a plain olive tile with the alt text rather than a
 * broken-image icon. Without a known origin (local development), the lettered
 * monogram is drawn instead, because a localhost URL is unreachable from any inbox.
 * Old Outlook ignores border-radius and renders a square tile, which still reads.
 */
export function BrandMark({ baseUrl }: { baseUrl?: string }) {
  return (
    <Section style={{ textAlign: 'center' }}>
      <div
        style={{
          width: '56px',
          height: '56px',
          margin: '0 auto',
          backgroundColor: olive,
          borderRadius: '15px',
          textAlign: 'center',
          lineHeight: '56px',
        }}
      >
        {baseUrl ? (
          <Img
            src={`${baseUrl}/logo.png`}
            width="32"
            height="32"
            alt="Anonify"
            style={{ display: 'inline-block', verticalAlign: 'middle', border: 0 }}
          />
        ) : (
          <span
            style={{
              fontFamily: serif,
              fontSize: '32px',
              fontWeight: 700,
              lineHeight: '56px',
              color: paper,
            }}
          >
            A
          </span>
        )}
      </div>
      <Text
        style={{
          margin: '10px 0 24px',
          fontFamily: serif,
          fontSize: '20px',
          fontWeight: 700,
          letterSpacing: '3px',
          color: olive,
        }}
      >
        ANONIFY
      </Text>
    </Section>
  );
}
