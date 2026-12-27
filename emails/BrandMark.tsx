import { Img, Section, Text } from '@react-email/components';

const olive = '#51602E';
const serif = "'Playfair Display', Georgia, 'Times New Roman', serif";

/**
 * The same mark the site header shows, as public/logo-v2.png in ink on the email's own
 * paper background. No tile behind it — the artwork stands alone.
 *
 * A PNG, not the SVG: Gmail and Outlook do not render SVG images. It is exported at
 * 132px from the vector in src/lib/mark.ts, three times the 44px it is drawn
 * at, so it stays sharp on high-density screens.
 *
 * New artwork needs a new file name: Gmail caches images by URL, so replacing the file
 * under the same name can leave inboxes showing the old mark.
 *
 * baseUrl always points at a public origin (see emailAssetOrigin), never localhost,
 * because an image an inbox cannot reach is a broken image.
 */
export function BrandMark({ baseUrl }: { baseUrl: string }) {
  return (
    <Section style={{ textAlign: 'center' }}>
      <Img
        src={`${baseUrl}/logo-v2.png`}
        width="44"
        height="44"
        alt="Anonify"
        style={{ display: 'block', margin: '0 auto', border: 0 }}
      />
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
