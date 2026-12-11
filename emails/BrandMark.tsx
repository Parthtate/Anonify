import { Img, Section, Text } from '@react-email/components';

const olive = '#51602E';
const serif = "'Playfair Display', Georgia, 'Times New Roman', serif";

/**
 * The same mark the site header shows: public/logo.png, in its original black, on
 * the olive tile. Mail clients cannot run CSS filters, so the artwork is used as-is
 * — which is also how SiteHeader renders it.
 *
 * baseUrl always points at a public origin (see emailAssetOrigin), never localhost,
 * because an image an inbox cannot reach is a broken image. The tile is drawn behind
 * the logo so a blocked image degrades to a plain olive tile with the alt text rather
 * than a broken-image icon. Old Outlook ignores border-radius and renders a square
 * tile, which still reads as the mark.
 */
export function BrandMark({ baseUrl }: { baseUrl: string }) {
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
        <Img
          src={`${baseUrl}/logo.png`}
          width="32"
          height="32"
          alt="Anonify"
          style={{ display: 'inline-block', verticalAlign: 'middle', border: 0 }}
        />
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
